import { z } from 'zod'

export const id = z.string().min(1).max(150)
export const title = z.string().trim().min(1, 'Enter a title.').max(120)
