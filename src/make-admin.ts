import { eq } from "drizzle-orm";
import { db, pool } from "./db/index.js";
import { classes, enrollments, session, user } from "./db/schema/index.js";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) throw new Error("Pass the email address of an existing account.");

try {
    await db.transaction(async tx => {
        const [target] = await tx.select({ id: user.id }).from(user).where(eq(user.email, email)).for("update");
        if (!target) throw new Error("Create the account before promoting it.");
        const [enrolled] = await tx.select({ id: enrollments.id }).from(enrollments).where(eq(enrollments.studentId, target.id)).limit(1);
        const [teaching] = await tx.select({ id: classes.id }).from(classes).where(eq(classes.teacherId, target.id)).limit(1);
        if (enrolled || teaching) throw new Error("Remove enrollments and teaching assignments before promoting the account.");
        await tx.update(user).set({ role: "admin" }).where(eq(user.id, target.id));
        await tx.delete(session).where(eq(session.userId, target.id));
    });
    console.log("Administrator access granted. Sign in again.");
} finally {
    await pool.end();
}
