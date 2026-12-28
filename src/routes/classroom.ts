import express from "express";
import type { ErrorRequestHandler, Request, RequestHandler } from "express";
import { and, count, eq, sql } from "drizzle-orm";
import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { fromNodeHeaders } from "better-auth/node";
import { db } from "../db/index.js";
import { account, activity, classes, classStatusEnum, departments, enrollments, roleEnum, session, subjects, user } from "../db/schema/index.js";
import { auth } from "../lib/auth.js";

export const router = express.Router();
const roles = roleEnum.enumValues;
const statuses = classStatusEnum.enumValues;
const resources = ["users", "departments", "subjects", "classes"] as const;
type Resource = typeof resources[number];
type Actor = NonNullable<Request["user"]>;
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

class ApiError extends Error {
    constructor(public status: number, message: string) { super(message); }
}

export const loadSession: RequestHandler = async (req, _res, next) => {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (session) {
        const role = roles.find(role => role === session.user.role);
        if (role) req.user = { id: session.user.id, role };
    }
    next();
};

function actor(req: Request): Actor {
    if (!req.user) throw new ApiError(401, "Sign in to continue.");
    return req.user;
}

function admin(req: Request) {
    const current = actor(req);
    if (current.role !== "admin") throw new ApiError(403, "Administrator access is required.");
    return current;
}

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const pattern = (value: string) => "%" + value.replace(/[\\%_]/g, "\\$&") + "%";

function integer(value: unknown) {
    const parsed = Number(value);
    if (!["string", "number"].includes(typeof value) || !Number.isInteger(parsed) || parsed < 1 || parsed > 2147483647) {
        throw new ApiError(400, "Enter a valid positive number.");
    }
    return parsed;
}

function field(value: unknown, label: string, max: number) {
    const result = text(value);
    if (!result || result.length > max) throw new ApiError(400, `${label} must contain 1–${max} characters.`);
    return result;
}

function choice<T extends string>(value: unknown, options: readonly T[], label: string): T {
    const match = options.find(option => option === value);
    if (!match) throw new ApiError(400, `Choose a valid ${label}.`);
    return match;
}

const seatCount = sql`(select count(*)::int from enrollments e where e.class_id = c.id)`;
const capacityBand = sql`case when ${seatCount} >= c.capacity then 'full'
    when ${seatCount} * 5 >= c.capacity::bigint * 4 then 'near' else 'available' end`;

function readable(resource: Resource, current: Actor) {
    return current.role === "admin" || resource === "classes" ||
        (current.role === "teacher" && resource !== "users");
}

async function records(resource: Resource, current: Actor, query: Request["query"], id?: string) {
    if (!readable(resource, current)) throw new ApiError(403, "You do not have access to these records.");
    const page = Math.min(1_000_000, Math.max(1, parseInt(text(query.page), 10) || 1));
    const limit = Math.min(100, Math.max(1, parseInt(text(query.limit), 10) || 10));
    const search = pattern(text(query.search).slice(0, 150));
    const filters = [];
    let source;
    let fields;
    let created = sql`r.created_at`;
    const sorts = new Map([["name", sql`lower(r.name)`], ["createdAt", created]]);
    const dates = sql`r.created_at as "createdAt", r.updated_at as "updatedAt"`;

    if (resource === "users") {
        source = sql`"user" r left join departments d on d.id = r.department_id`;
        fields = sql`r.id, r.name, r.email, r.role, r.image, r.email_verified as "emailVerified", ${dates},
            r.department_id as "departmentId",
            case when d.id is not null then json_build_object('id', d.id, 'name', d.name, 'code', d.code) end as department`;
        if (search !== "%%") filters.push(sql`(r.name ilike ${search} or r.email ilike ${search})`);
        if (text(query.role)) filters.push(sql`r.role::text = ${text(query.role)}`);
        if (text(query.departmentId)) filters.push(sql`r.department_id = ${integer(query.departmentId)}`);
        sorts.set("email", sql`lower(r.email)`).set("role", sql`r.role`);
    } else if (resource === "classes") {
        source = sql`classes c join subjects s on s.id = c.subject_id
            join departments d on d.id = s.department_id join "user" t on t.id = c.teacher_id`;
        fields = sql`c.id, c.name, c.description, c.capacity, c.status, c.schedules,
            c.banner_url as "bannerUrl", c.banner_cld_pub_id as "bannerCldPubId",
            c.subject_id as "subjectId", c.teacher_id as "teacherId",
            c.created_at as "createdAt", c.updated_at as "updatedAt",
            ${current.role !== "student" ? sql`c.invite_code` : sql`null`} as "inviteCode",
            ${seatCount} as "enrolledCount", ${capacityBand} as "capacityBand",
            json_build_object('id', s.id, 'name', s.name, 'code', s.code, 'description', s.description) as subject,
            json_build_object('id', d.id, 'name', d.name, 'code', d.code, 'description', d.description) as department,
            json_build_object('id', t.id, 'name', t.name, 'image', t.image) as teacher`;
        if (current.role === "teacher") filters.push(sql`c.teacher_id = ${current.id}`);
        if (current.role === "student") filters.push(sql`exists (
            select 1 from enrollments where class_id = c.id and student_id = ${current.id})`);
        if (search !== "%%") filters.push(sql`(c.name ilike ${search} or s.name ilike ${search}
            or s.code ilike ${search} or t.name ilike ${search})`);
        if (text(query.status)) filters.push(sql`c.status::text = ${text(query.status)}`);
        if (text(query.capacity)) filters.push(sql`${capacityBand} = ${text(query.capacity)}`);
        if (text(query.departmentId)) filters.push(sql`d.id = ${integer(query.departmentId)}`);
        created = sql`c.created_at`;
        sorts.set("name", sql`lower(c.name)`).set("createdAt", created)
            .set("status", sql`c.status`).set("capacity", sql`c.capacity`).set("enrolledCount", seatCount);
    } else {
        source = resource === "subjects" ? sql`subjects r join departments d on d.id = r.department_id` : sql`departments r`;
        fields = sql`r.id, r.name, r.code, r.description, ${dates}`;
        if (resource === "subjects") {
            fields.append(sql`, r.department_id as "departmentId",
                json_build_object('id', d.id, 'name', d.name, 'code', d.code) as department`);
            if (text(query.departmentId)) filters.push(sql`d.id = ${integer(query.departmentId)}`);
            if (text(query.department)) filters.push(sql`d.name ilike ${pattern(text(query.department))}`);
        }
        if (search !== "%%") filters.push(sql`(r.name ilike ${search} or r.code ilike ${search} or r.description ilike ${search})`);
        sorts.set("code", sql`lower(r.code)`);
    }

    const key = resource === "classes" ? sql`c.id` : sql`r.id`;
    if (id !== undefined) filters.push(sql`${key} = ${resource === "users" ? id : integer(id)}`);
    for (const [param, comparison] of [["from", sql`>=`], ["to", sql`<`]] as const) {
        const value = text(query[param]);
        if (!value) continue;
        const date = new Date(value + "T00:00:00Z");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000") || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
            throw new ApiError(400, "Enter a valid date.");
        }
        filters.push(sql`${created} ${comparison} (${value}::date + ${param === "to" ? 1 : 0}::int)`);
    }

    const where = filters.length ? sql`where ${sql.join(filters, sql` and `)}` : sql``;
    const sort = sorts.get(text(query.sort)) ?? created;
    const direction = query.order === "asc" ? sql`asc` : sql`desc`;
    const data = await db.execute(sql`select ${fields} from ${source} ${where}
        order by ${sort} ${direction}, ${key} ${direction} limit ${id === undefined ? limit : 1} offset ${id === undefined ? (page - 1) * limit : 0}`);
    if (id !== undefined) return { data: data.rows, pagination: { page: 1, limit: 1, total: data.rows.length, totalPages: 1 } };
    const total = Number((await db.execute(sql`select count(*) from ${source} ${where}`)).rows[0]?.count ?? 0);
    return { data: data.rows, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

function log(tx: Transaction, resource: Resource, id: string | number, action: string, label: string) {
    return tx.insert(activity).values({ resource, recordId: String(id), action, label });
}

async function lockClass(tx: Transaction, id: number, current: Actor) {
    const [row] = await tx.select().from(classes).where(eq(classes.id, id)).for("update");
    if (!row) throw new ApiError(404, "Class not found.");
    if (current.role !== "admin" && (current.role !== "teacher" || row.teacherId !== current.id)) {
        throw new ApiError(403, "You cannot manage this class.");
    }
    return row;
}

async function enroll(tx: Transaction, selected: typeof classes.$inferSelect, studentId: string) {
    if (selected.status !== "active") throw new ApiError(409, "Only active classes accept enrollments.");
    const [student] = await tx.select().from(user).where(eq(user.id, studentId)).for("update");
    if (student?.role !== "student") throw new ApiError(400, "Select a student account.");
    const [existing] = await tx.select({ id: enrollments.id }).from(enrollments)
        .where(and(eq(enrollments.classId, selected.id), eq(enrollments.studentId, studentId)));
    if (existing) throw new ApiError(409, "This student is already enrolled.");
    const [seats] = await tx.select({ total: count() }).from(enrollments).where(eq(enrollments.classId, selected.id));
    if ((seats?.total ?? 0) >= selected.capacity) throw new ApiError(409, "This class is full.");
    await tx.insert(enrollments).values({ classId: selected.id, studentId });
    await log(tx, "classes", selected.id, "Student enrolled", `${student.name} · ${selected.name}`);
}

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
function schedules(value: unknown) {
    if (value === undefined) return undefined;
    if (!Array.isArray(value) || value.length > 30) throw new ApiError(400, "Add up to 30 schedule entries.");
    const validTime = /^([01]\d|2[0-3]):[0-5]\d$/;
    const entries = value.map(entry => {
        const day = choice(entry?.day, days, "weekday");
        const startTime = text(entry?.startTime);
        const endTime = text(entry?.endTime);
        if (!validTime.test(startTime) || !validTime.test(endTime) || startTime >= endTime) {
            throw new ApiError(400, "Every schedule must end after it starts.");
        }
        return { day, startTime, endTime };
    });
    if (entries.some((entry, i) => entries.slice(0, i).some(other =>
        entry.day === other.day && entry.startTime < other.endTime && entry.endTime > other.startTime))) {
        throw new ApiError(400, "Class schedules cannot overlap.");
    }
    return entries;
}

function banner(value: unknown) {
    if (value === null || value === "") return null;
    if (value === undefined) return undefined;
    const result = field(value, "Banner URL", 2048);
    if (!URL.canParse(result) || !["https:", "http:"].includes(new URL(result).protocol)) {
        throw new ApiError(400, "Enter a valid banner URL.");
    }
    return result;
}

async function save(resource: Resource, req: Request) {
    const current = admin(req);
    const id = typeof req.params.id === "string" ? req.params.id : undefined;
    const body = req.body ?? {};
    const name = field(body.name, "Name", 255);
    const password: unknown = body.password;
    if (resource === "users" && id === undefined &&
        (typeof password !== "string" || password.length < 8 || password.length > 128)) {
        throw new ApiError(400, "Use a password with 8–128 characters.");
    }
    const passwordHash = resource === "users" && id === undefined ? await hashPassword(password as string) : null;

    return db.transaction(async tx => {
        let saved: { id: string | number; name: string } | undefined;
        if (resource === "users") {
            const email = field(body.email, "Email", 254).toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, "Enter a valid email address.");
            const role = choice(body.role, roles, "role");
            const departmentId = body.departmentId === undefined ? undefined
                : body.departmentId === "" || body.departmentId === null ? null : integer(body.departmentId);
            if (id !== undefined) {
                await tx.execute(sql`select pg_advisory_xact_lock(741920)`);
                const [actingAdmin] = await tx.select({ role: user.role }).from(user).where(eq(user.id, current.id));
                if (actingAdmin?.role !== "admin") throw new ApiError(403, "Administrator access is required.");
                if (id === current.id && role !== "admin") throw new ApiError(409, "You cannot change your own administrator role.");
                const [previous] = await tx.select().from(user).where(eq(user.id, id)).for("update");
                if (!previous) throw new ApiError(404, "User not found.");
                if (previous.role !== role) {
                    const [teaching] = await tx.select({ id: classes.id }).from(classes).where(eq(classes.teacherId, id)).limit(1);
                    const [enrolled] = await tx.select({ id: enrollments.id }).from(enrollments).where(eq(enrollments.studentId, id)).limit(1);
                    if (teaching || enrolled) throw new ApiError(409, "Remove teaching assignments or enrollments before changing this role.");
                }
                [saved] = await tx.update(user).set({
                    name, email, role, departmentId, emailVerified: previous.email === email && previous.emailVerified,
                }).where(eq(user.id, id)).returning({ id: user.id, name: user.name });
                if (previous.role !== role || previous.email !== email) {
                    await tx.delete(session).where(eq(session.userId, id));
                }
            } else {
                const userId = randomUUID();
                [saved] = await tx.insert(user).values({ id: userId, name, email, role, departmentId }).returning({ id: user.id, name: user.name });
                await tx.insert(account).values({
                    id: randomUUID(), userId, accountId: userId, providerId: "credential", password: passwordHash,
                });
            }
        } else if (resource === "classes") {
            const teacherId = field(body.teacherId, "Teacher", 255);
            const [teacher] = await tx.select({ role: user.role }).from(user).where(eq(user.id, teacherId)).for("update");
            if (teacher?.role !== "teacher") throw new ApiError(400, "Select a teacher account.");
            const values = {
                name, teacherId, subjectId: integer(body.subjectId), capacity: integer(body.capacity),
                description: text(body.description).slice(0, 10000), status: choice(body.status, statuses, "status"),
                schedules: schedules(body.schedules), bannerUrl: banner(body.bannerUrl),
                bannerCldPubId: body.bannerCldPubId === null ? null : body.bannerCldPubId === undefined ? undefined : text(body.bannerCldPubId).slice(0, 255),
            };
            if (id !== undefined) {
                const row = await lockClass(tx, integer(id), current);
                const [seats] = await tx.select({ total: count() }).from(enrollments).where(eq(enrollments.classId, row.id));
                if ((seats?.total ?? 0) > values.capacity) throw new ApiError(409, "Capacity cannot be lower than the current enrollment.");
                [saved] = await tx.update(classes).set(values).where(eq(classes.id, row.id)).returning({ id: classes.id, name: classes.name });
            } else {
                [saved] = await tx.insert(classes).values({ ...values, inviteCode: randomBytes(8).toString("hex").toUpperCase() })
                    .returning({ id: classes.id, name: classes.name });
            }
        } else {
            const values = { name, code: field(body.code, "Code", 50), description: body.description ? field(body.description, "Description", 255) : null };
            if (resource === "departments") {
                [saved] = id === undefined ? await tx.insert(departments).values(values).returning()
                    : await tx.update(departments).set(values).where(eq(departments.id, integer(id))).returning();
            } else {
                const subject = { ...values, departmentId: integer(body.departmentId) };
                [saved] = id === undefined ? await tx.insert(subjects).values(subject).returning()
                    : await tx.update(subjects).set(subject).where(eq(subjects.id, integer(id))).returning();
            }
        }
        if (!saved) throw new ApiError(404, "Record not found.");
        await log(tx, resource, saved.id, id === undefined ? "Created" : "Updated", saved.name);
        return saved;
    });
}

router.use((req, _res, next) => {
    const origin = req.get("origin");
    if (req.method !== "GET" && origin && origin !== process.env.FRONTEND_URL && origin !== process.env.BETTER_AUTH_URL) {
        return next(new ApiError(403, "This origin cannot modify classroom data."));
    }
    next();
});

router.get("/me", (req, res) => { res.json({ data: actor(req) }); });
router.get("/search", async (req, res) => {
    const current = actor(req);
    const search = text(req.query.q);
    const groups = !search ? [] : await Promise.all(resources.filter(resource => readable(resource, current)).map(async resource => ({
        resource,
        results: (await records(resource, current, { search, limit: "6", sort: "name", order: "asc" })).data
            .map(({ id, name, code, email }) => ({ id, name, subtitle: code ?? email })),
    })));
    res.json({ data: groups });
});

router.post("/classes/join", async (req, res) => {
    const current = actor(req);
    if (current.role !== "student") throw new ApiError(403, "Only students can join with an invite code.");
    const code = field(req.body?.code, "Invite code", 64).toUpperCase();
    const id = await db.transaction(async tx => {
        const [selected] = await tx.select().from(classes).where(eq(classes.inviteCode, code)).for("update");
        if (!selected) throw new ApiError(404, "Invite code not found.");
        await enroll(tx, selected, current.id);
        return selected.id;
    });
    res.status(201).json({ data: { id } });
});

router.route("/classes/:id/enrollments")
    .get(async (req, res) => {
        const current = actor(req);
        const id = integer(req.params.id);
        const data = await db.transaction(async tx => {
            await lockClass(tx, id, current);
            return tx.select({ id: user.id, name: user.name, email: user.email, createdAt: enrollments.createdAt })
                .from(enrollments).innerJoin(user, eq(user.id, enrollments.studentId))
                .where(eq(enrollments.classId, id)).orderBy(user.name, user.id);
        });
        res.json({ data });
    })
    .post(async (req, res) => {
        const current = actor(req);
        const id = integer(req.params.id);
        await db.transaction(async tx => enroll(tx, await lockClass(tx, id, current), field(req.body?.studentId, "Student", 255)));
        res.status(201).json({ data: { id } });
    });

router.get("/classes/:id/students", async (req, res) => {
    const current = actor(req);
    const id = integer(req.params.id);
    const data = await db.transaction(async tx => {
        await lockClass(tx, id, current);
        const search = pattern(text(req.query.search).slice(0, 150));
        return tx.select({ id: user.id, name: user.name, email: user.email }).from(user)
            .where(and(eq(user.role, "student"), sql`(${user.name} ilike ${search} or ${user.email} ilike ${search})`,
                sql`not exists (select 1 from enrollments e where e.class_id = ${id} and e.student_id = ${user.id})`))
            .orderBy(user.name, user.id).limit(30);
    });
    res.json({ data });
});

router.delete("/classes/:id/enrollments/:studentId", async (req, res) => {
    const current = actor(req);
    const id = integer(req.params.id);
    await db.transaction(async tx => {
        const selected = await lockClass(tx, id, current);
        const [removed] = await tx.delete(enrollments).where(and(eq(enrollments.classId, id), eq(enrollments.studentId, req.params.studentId))).returning();
        if (!removed) throw new ApiError(404, "Enrollment not found.");
        const [student] = await tx.select({ name: user.name }).from(user).where(eq(user.id, removed.studentId));
        await log(tx, "classes", id, "Student removed", `${student?.name ?? "Student"} · ${selected.name}`);
    });
    res.sendStatus(204);
});

router.post("/classes/:id/invite", async (req, res) => {
    const current = actor(req);
    const id = integer(req.params.id);
    const inviteCode = randomBytes(8).toString("hex").toUpperCase();
    await db.transaction(async tx => {
        const row = await lockClass(tx, id, current);
        await tx.update(classes).set({ inviteCode }).where(eq(classes.id, id));
        await log(tx, "classes", id, "Invite code rotated", row.name);
    });
    res.json({ data: { inviteCode } });
});

for (const resource of resources) {
    router.get(`/${resource}`, async (req, res) => {
        res.json(await records(resource, actor(req), req.query));
    });
    router.get(`/${resource}/:id`, async (req, res) => {
        const { data: [data] } = await records(resource, actor(req), {}, req.params.id);
        if (!data) throw new ApiError(404, "Record not found.");
        res.json({ data });
    });
    router.post(`/${resource}`, async (req, res) => { res.status(201).json({ data: await save(resource, req) }); });
    router.put(`/${resource}/:id`, async (req, res) => { res.json({ data: await save(resource, req) }); });
    router.delete(`/${resource}/:id`, async (req, res) => {
        const current = admin(req);
        const id = req.params.id;
        if (resource === "users" && id === current.id) throw new ApiError(409, "You cannot delete your own account.");
        await db.transaction(async tx => {
            let deleted: { id: number | string; name: string } | undefined;
            if (resource === "users") {
                await tx.execute(sql`select pg_advisory_xact_lock(741920)`);
                const [actingAdmin] = await tx.select({ role: user.role }).from(user).where(eq(user.id, current.id));
                if (actingAdmin?.role !== "admin") throw new ApiError(403, "Administrator access is required.");
                [deleted] = await tx.delete(user).where(eq(user.id, id)).returning();
            }
            if (resource === "departments") [deleted] = await tx.delete(departments).where(eq(departments.id, integer(id))).returning();
            if (resource === "subjects") [deleted] = await tx.delete(subjects).where(eq(subjects.id, integer(id))).returning();
            if (resource === "classes") [deleted] = await tx.delete(classes).where(eq(classes.id, integer(id))).returning();
            if (!deleted) throw new ApiError(404, "Record not found.");
            await log(tx, resource, id, "Deleted", deleted.name);
        });
        res.sendStatus(204);
    });
}

router.get("/dashboard", async (req, res) => {
    admin(req);
    const snapshot = await db.execute(sql`
        with occupancy as (
            select c.id, c.status, c.capacity, c.subject_id, count(e.id)::int as enrolled
            from classes c left join enrollments e on e.class_id = c.id group by c.id
        ), months as (
            select generate_series(date_trunc('month', now()) - interval '5 months',
                date_trunc('month', now()), interval '1 month') as month
        ), trend as (
            select date_trunc('month', created_at) as month, count(*)::int as value
            from activity where resource = 'classes' and action = 'Student enrolled'
                and created_at >= (select min(month) from months) group by 1
        )
        select
            (select count(*)::int from "user") as users,
            (select count(*)::int from departments) as departments,
            (select count(*)::int from subjects) as subjects,
            (select count(*)::int from classes) as classes,
            (select count(*)::int from enrollments) as enrollments,
            (select count(*)::int from occupancy where status = 'active') as "activeClasses",
            (select coalesce(sum(greatest(capacity - enrolled, 0)), 0)::double precision from occupancy where status = 'active') as "openSeats",
            (select count(*)::int from occupancy where status = 'active' and enrolled::bigint * 5 >= capacity::bigint * 4) as "capacityWarnings",
            (select json_agg(json_build_object('label', to_char(months.month, 'Mon'), 'value', coalesce(trend.value, 0)) order by months.month)
                from months left join trend using (month)) as trend,
            (select coalesce(json_agg(dept), '[]') from (
                select d.name as label, count(o.id)::int as value from departments d
                left join subjects s on s.department_id = d.id left join occupancy o on o.subject_id = s.id
                group by d.id order by value desc, label
            ) dept) as "byDepartment",
            (select json_build_array(
                json_build_object('label', 'Available', 'value', count(*) filter (where enrolled::bigint * 5 < capacity::bigint * 4)),
                json_build_object('label', 'Near capacity', 'value', count(*) filter (where enrolled < capacity and enrolled::bigint * 5 >= capacity::bigint * 4)),
                json_build_object('label', 'Full', 'value', count(*) filter (where enrolled >= capacity)))
                from occupancy where status = 'active') as "capacityStatus",
            (select json_agg(distribution) from (
                select roles.role::text as label, count(u.id)::int as value from unnest(enum_range(null::role)) as roles(role)
                left join "user" u on u.role = roles.role group by roles.role order by roles.role
            ) distribution) as distribution,
            (select coalesce(json_agg(recent), '[]') from (
                select id, resource, record_id as "recordId", action, label, created_at as "createdAt"
                from activity order by created_at desc, id desc limit 8
            ) recent) as activity
    `);
    res.json({ data: snapshot.rows[0] });
});

export const handleApiError: ErrorRequestHandler = (error, req, res, _next) => {
    if (error instanceof ApiError) { res.status(error.status).json({ error: error.message }); return; }
    const code = error.cause?.code ?? error.code;
    if (code === "23505") { res.status(409).json({ error: "That email or code is already in use." }); return; }
    if (code === "23503" || code === "23001") {
        res.status(409).json({ error: req.method === "DELETE"
            ? "This record is still in use. Remove its dependencies before deleting."
            : "A related record is missing. Refresh the page and try again." });
        return;
    }
    if (code === "40P01" || code === "40001") { res.status(409).json({ error: "Another update was made at the same time. Please retry." }); return; }
    if (error.status === 400 || error.status === 413) { res.status(error.status).json({ error: "Invalid request body." }); return; }
    console.error("Classroom API error", { name: error.name, code });
    res.status(500).json({ error: "The request could not be completed." });
};
