import type { BetterAuthOptions } from 'better-auth'
import { passwordLimits } from '../../shared/auth.ts'

export const authOptions = {
  appName: 'Tech from the Inside Out',
  emailAndPassword: {
    enabled: true,
    minPasswordLength: passwordLimits.min,
    maxPasswordLength: passwordLimits.max,
  },
  session: {
    expiresIn: 7 * 24 * 60 * 60,
    disableSessionRefresh: true,
    cookieCache: { enabled: false },
  },
  rateLimit: {
    enabled: true,
    storage: 'database',
    customRules: {
      '/sign-in/email': { window: 60, max: 8 },
      '/sign-up/email': { window: 60, max: 5 },
    },
  },
} satisfies BetterAuthOptions
