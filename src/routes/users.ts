import express from "express";
import { and, or, ilike, eq, desc, sql, getTableColumns } from "drizzle-orm";
import { roleEnum, user } from "../db/schema/index.js";
import { db } from "../db/index.js";

const router = express.Router();

router.get("/", async (req, res) => {
    try {
        const { search, role, page = 1, limit = 10 } = req.query;
        const currentPage = Math.max(1, parseInt(String(page), 10) || 1);
        const limitPerPage = Math.min(Math.max(1, parseInt(String(limit), 10) || 10), 100);

        const offset = (currentPage - 1) * limitPerPage;

        const filterConditions = [];

        if (search) {
            filterConditions.push(
                or(
                    ilike(user.name, `%${search}%`),
                    ilike(user.email, `%${search}%`)
                )
            );
        }

        if (role) {
            const matchingRole = roleEnum.enumValues.find(value => value === role);
            filterConditions.push(matchingRole ? eq(user.role, matchingRole) : sql`false`);
        }

        const whereClause = filterConditions.length > 0 ? and(...filterConditions) : undefined;

        const countResult = await db
            .select({ count: sql`count(*)`.mapWith(Number) })
            .from(user)
            .where(whereClause);

        const totalCount = countResult[0]?.count || 0;

        const userList = await db
            .select(getTableColumns(user))
            .from(user)
            .where(whereClause)
            .orderBy(desc(user.createdAt))
            .limit(limitPerPage)
            .offset(offset);

        res.status(200).json({
            data: userList,
            pagination: {
                page: currentPage,
                limit: limitPerPage,
                total: totalCount,
                totalPages: Math.ceil(totalCount / limitPerPage)
            }
        });
    }
    catch (e) {
        console.error(`Get /users error: ${e}`);
        res.status(500).json({ error: "Failed to get users" });
    }
});

export default router;
