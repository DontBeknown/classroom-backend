import express from 'express';
import { and, count, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { classes, classStatusEnum, subjects, user } from '../db/schema/index.js';


const router = express.Router();

router.get('/', async (req, res) => {
    try {
        const { search, status, page = 1, limit = 10 } = req.query;
        const currentPage = Math.max(1, parseInt(String(page), 10) || 1);
        const limitPerPage = Math.min(Math.max(1, parseInt(String(limit), 10) || 10), 100);
        const offset = (currentPage - 1) * limitPerPage;
        const filters = [];

        if (typeof search === 'string' && search.trim()) {
            const pattern = `%${search.trim().replace(/[\\%_]/g, '\\$&')}%`;
            filters.push(or(ilike(classes.name, pattern), ilike(subjects.name, pattern), ilike(subjects.code, pattern)));
        }

        if (status) {
            const matchingStatus = classStatusEnum.enumValues.find(value => value === status);
            filters.push(matchingStatus ? eq(classes.status, matchingStatus) : sql`false`);
        }

        const whereClause = and(...filters);
        const [countResult] = await db
            .select({ count: count() })
            .from(classes)
            .innerJoin(subjects, eq(classes.subjectId, subjects.id))
            .where(whereClause);

        const total = countResult?.count ?? 0;
        const data = await db
            .select({
                id: classes.id,
                name: classes.name,
                description: classes.description,
                status: classes.status,
                capacity: classes.capacity,
                subject: { name: subjects.name, code: subjects.code },
                teacher: { name: user.name },
            })
            .from(classes)
            .innerJoin(subjects, eq(classes.subjectId, subjects.id))
            .innerJoin(user, eq(classes.teacherId, user.id))
            .where(whereClause)
            .orderBy(desc(classes.id))
            .limit(limitPerPage)
            .offset(offset);

        res.json({
            data,
            pagination: {
                page: currentPage,
                limit: limitPerPage,
                total,
                totalPages: Math.ceil(total / limitPerPage),
            },
        });
    } catch (error) {
        console.error('GET /classes error:', error);
        res.status(500).json({ error: 'Failed to get classes' });
    }
});

router.post('/', async (req, res) => {
    try {
        const { name, teacherId, subjctId, capacity, description, status, bannerUrl, bannerCldPubId } = req.body;

        const [createdClass] = await db
            .insert(classes)
            .values({
                ...req.body,
                inviteCode: Math.random().toString(36).substring(2, 9).toUpperCase(), schedule: []
            })
            .returning({ id: classes.id });

        if (!createdClass) {
            throw Error;
        }
        res.status(201).json({ data: createdClass });
    }
    catch (err) {
        console.error(`POST /classes error ${err}`);
        res.status(500).json({ error: err })
    }
})

export default router;
