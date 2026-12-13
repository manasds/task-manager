import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { pool } from '../db';
import { pushChanges, pushRequestSchema } from '../sync';
import {
  activityCategorySchema, activityPrioritySchema, activityStatusSchema, storedActivitySchema, type Activity,
} from '../../types/activity';
import { moveToStatus } from '../../utils/taskTransitions';
import { InputError, id, page } from './common';

export const listTasksSchema = z.strictObject({ ...page, status: activityStatusSchema.optional() });

const fields = {
  title: z.string().trim().min(1).max(300),
  description: z.string().max(5000).optional(),
  date: z.iso.date().describe('Start day in the user’s calendar, YYYY-MM-DD'),
  deadline: z.iso.date().optional(),
  scheduledTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  category: activityCategorySchema.optional(),
  priority: activityPrioritySchema.optional(),
  estimatedMinutes: z.int().min(0).max(1440).optional(),
};

export const createTaskSchema = z.strictObject(fields);
export const versioned = z.strictObject({ id, version: z.int().positive() });

export const updateTaskSchema = createTaskSchema.partial().extend({
  ...versioned.shape,
  status: activityStatusSchema.optional(),
  deadline: fields.deadline.nullable(),
  scheduledTime: fields.scheduledTime.nullable(),
});

interface TaskRow { data: Activity; server_seq: string }

export async function listTasks(user: string, { query, status, limit, offset }: z.infer<typeof listTasksSchema>) {
  const { rows } = await pool.query<TaskRow>(
    `SELECT data, server_seq FROM activities WHERE user_id = $1 AND data IS NOT NULL
       AND ($2::text IS NULL OR strpos(lower(concat_ws(' ', data->>'title', data->>'description')), lower($2)) > 0)
       AND ($3::text IS NULL OR data->>'status' = $3)
     ORDER BY server_seq DESC LIMIT $4 OFFSET $5`, [user, query, status, limit + 1, offset]
  );

  const tasks = rows.slice(0, limit).map(row => {
    const { id, title, status, priority, date, deadline, scheduledTime } = storedActivitySchema.parse(row.data);

    return { id, version: Number(row.server_seq), title: title.slice(0, 300), status, priority, date, deadline, scheduledTime };
  });

  return { tasks, nextOffset: rows.length > limit ? offset + limit : null };
}

export async function getTask(user: string, taskId: string) {
  const { rows } = await pool.query<TaskRow>(
    'SELECT data, server_seq FROM activities WHERE user_id = $1 AND id = $2 AND data IS NOT NULL',
    [user, taskId]
  );

  if (!rows.length) throw new InputError('Task not found.');

  return { task: storedActivitySchema.parse(rows[0].data), version: Number(rows[0].server_seq) };
}

async function write(user: string, taskId: string, version: number, data: Activity | null) {
  const request = pushRequestSchema.safeParse({
    changes: [{ id: taskId, baseSeq: version, data, updatedAt: new Date().toISOString() }],
  });

  if (!request.success) throw new InputError('Task exceeds the sync size limit.');

  const result = await pushChanges(user, request.data, 'exact');

  if (!result.applied.length) throw new InputError('Task changed or missing. Read it again before editing.');

  return result.applied[0].seq;
}

export async function createTask(user: string, input: z.infer<typeof createTaskSchema>) {
  const task: Activity = {
    ...input, id: randomUUID(), status: 'backlog', createdAt: new Date().toISOString(),
    priority: input.priority ?? 'medium', category: input.category ?? 'build',
    estimatedMinutes: input.estimatedMinutes ?? 30, actualMinutes: 0, subtasks: [],
  };

  return { task, version: await write(user, task.id, 0, task) };
}

export async function updateTask(user: string, input: z.infer<typeof updateTaskSchema>) {
  const { id, version, status, deadline, scheduledTime, ...patch } = input;

  if (Object.keys(input).length === 2) throw new InputError('Provide at least one field to change.');

  const { task } = await getTask(user, id);
  const now = new Date().toISOString();
  const edited = moveToStatus({ ...task, ...patch, updatedAt: now }, status ?? task.status, now);

  if (deadline !== undefined) edited.deadline = deadline ?? undefined;

  if (scheduledTime !== undefined) edited.scheduledTime = scheduledTime ?? undefined;

  return { task: edited, version: await write(user, id, version, edited) };
}

export async function deleteTask(user: string, { id, version }: z.infer<typeof versioned>) {
  await write(user, id, version, null);

  return { deleted: id };
}
