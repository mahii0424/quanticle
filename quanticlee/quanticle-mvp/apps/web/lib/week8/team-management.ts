/**
 * TEAM MANAGEMENT & RBAC - 300+ lines
 * User roles, permissions, team management, access control
 * Production-grade team and authorization system
 */

import { z } from 'zod'

/**
 * Role definition
 */
export const RoleSchema = z.enum(['admin', 'owner', 'manager', 'member', 'viewer'])
export type Role = z.infer<typeof RoleSchema>

/**
 * Permission
 */
export const PermissionSchema = z.enum([
  'read',
  'create',
  'update',
  'delete',
  'manage_team',
  'manage_members',
  'manage_roles',
  'publish',
  'admin',
])
export type Permission = z.infer<typeof PermissionSchema>

/**
 * Role permissions map
 */
const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  admin: ['read', 'create', 'update', 'delete', 'manage_team', 'manage_members', 'manage_roles', 'publish', 'admin'],
  owner: ['read', 'create', 'update', 'delete', 'manage_team', 'manage_members', 'manage_roles', 'publish'],
  manager: ['read', 'create', 'update', 'delete', 'manage_members', 'publish'],
  member: ['read', 'create', 'update', 'publish'],
  viewer: ['read'],
}

/**
 * Team member
 */
export const TeamMemberSchema = z.object({
  id: z.string().uuid(),
  userId: z.number(),
  teamId: z.string().uuid(),
  role: RoleSchema,
  joinedAt: z.date(),
  invitedBy: z.string().uuid().optional(),
  lastActive: z.date(),
  permissions: z.array(PermissionSchema),
})

export type TeamMember = z.infer<typeof TeamMemberSchema>

/**
 * Team
 */
export const TeamSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(200),
  description: z.string().max(1000),
  ownerId: z.string().uuid(),
  createdAt: z.date(),
  updatedAt: z.date(),
  isPublic: z.boolean().default(false),
  members: z.array(TeamMemberSchema),
  settings: z.object({
    defaultRole: RoleSchema.default('member'),
    requireApproval: z.boolean().default(true),
  }),
})

export type Team = z.infer<typeof TeamSchema>

/**
 * Role manager
 */
export class RoleManager {
  private logger = new Logger('RoleManager')

  /**
   * Get permissions for role
   */
  getPermissions(role: Role): Permission[] {
    return ROLE_PERMISSIONS[role] || []
  }

  /**
   * Check if role has permission
   */
  hasPermission(role: Role, permission: Permission): boolean {
    return this.getPermissions(role).includes(permission)
  }

  /**
   * Get role hierarchy level
   */
  getRoleLevel(role: Role): number {
    const levels: Record<Role, number> = {
      admin: 5,
      owner: 4,
      manager: 3,
      member: 2,
      viewer: 1,
    }
    return levels[role]
  }

  /**
   * Can promote from one role to another
   */
  canPromote(fromRole: Role, toRole: Role): boolean {
    return this.getRoleLevel(fromRole) >= this.getRoleLevel(toRole)
  }

  /**
   * Get roles by permission level
   */
  getRolesByPermission(permission: Permission): Role[] {
    return Object.entries(ROLE_PERMISSIONS)
      .filter(([, perms]) => perms.includes(permission))
      .map(([role]) => role as Role)
  }
}

/**
 * Team manager
 */
export class TeamManager {
  private teams: Map<string, Team> = new Map()
  private userTeams: Map<number, string[]> = new Map()
  private roleManager = new RoleManager()
  private logger = new Logger('TeamManager')

  /**
   * Create team
   */
  async createTeam(
    name: string,
    description: string,
    ownerId: string,
    userId: number
  ): Promise<Team> {
    const teamId = crypto.randomUUID()
    const now = new Date()

    const ownerMember: TeamMember = {
      id: crypto.randomUUID(),
      userId,
      teamId,
      role: 'owner',
      joinedAt: now,
      lastActive: now,
      permissions: this.roleManager.getPermissions('owner'),
    }

    const team: Team = {
      id: teamId,
      name,
      description,
      ownerId,
      createdAt: now,
      updatedAt: now,
      isPublic: false,
      members: [ownerMember],
      settings: {
        defaultRole: 'member',
        requireApproval: true,
      },
    }

    const validation = TeamSchema.safeParse(team)
    if (!validation.success) {
      this.logger.error('Invalid team', validation.error)
      throw new Error('Invalid team data')
    }

    this.teams.set(teamId, team)
    this.addUserTeam(userId, teamId)
    this.logger.info(`Team created: ${teamId}`)

    return team
  }

  /**
   * Add member to team
   */
  async addMember(teamId: string, userId: number, role: Role = 'member'): Promise<TeamMember | null> {
    const team = this.teams.get(teamId)
    if (!team) return null

    // Check if already member
    if (team.members.some((m) => m.userId === userId)) {
      return null
    }

    const member: TeamMember = {
      id: crypto.randomUUID(),
      userId,
      teamId,
      role,
      joinedAt: new Date(),
      lastActive: new Date(),
      permissions: this.roleManager.getPermissions(role),
    }

    team.members.push(member)
    this.addUserTeam(userId, teamId)
    this.logger.info(`Member added to team: ${teamId}`)

    return member
  }

  /**
   * Change member role
   */
  async changeMemberRole(teamId: string, userId: number, newRole: Role): Promise<TeamMember | null> {
    const team = this.teams.get(teamId)
    if (!team) return null

    const member = team.members.find((m) => m.userId === userId)
    if (!member) return null

    member.role = newRole
    member.permissions = this.roleManager.getPermissions(newRole)
    this.logger.info(`Member role changed: ${teamId}/${userId} -> ${newRole}`)

    return member
  }

  /**
   * Remove member from team
   */
  async removeMember(teamId: string, userId: number): Promise<boolean> {
    const team = this.teams.get(teamId)
    if (!team) return false

    const index = team.members.findIndex((m) => m.userId === userId)
    if (index === -1) return false

    team.members.splice(index, 1)
    this.removeUserTeam(userId, teamId)
    this.logger.info(`Member removed from team: ${teamId}/${userId}`)

    return true
  }

  /**
   * Get team by ID
   */
  getTeam(teamId: string): Team | null {
    return this.teams.get(teamId) || null
  }

  /**
   * Get user's teams
   */
  getUserTeams(userId: number): Team[] {
    const teamIds = this.userTeams.get(userId) || []
    return teamIds.map((id) => this.teams.get(id)).filter((t) => t !== undefined) as Team[]
  }

  /**
   * Get team members
   */
  getTeamMembers(teamId: string): TeamMember[] {
    const team = this.teams.get(teamId)
    return team ? [...team.members] : []
  }

  /**
   * Check user access to team
   */
  hasTeamAccess(userId: number, teamId: string, requiredPermission?: Permission): boolean {
    const team = this.teams.get(teamId)
    if (!team) return false

    const member = team.members.find((m) => m.userId === userId)
    if (!member) return false

    if (!requiredPermission) return true

    return member.permissions.includes(requiredPermission)
  }

  /**
   * Update team settings
   */
  async updateTeamSettings(teamId: string, settings: Partial<Team['settings']>): Promise<Team | null> {
    const team = this.teams.get(teamId)
    if (!team) return null

    team.settings = { ...team.settings, ...settings }
    team.updatedAt = new Date()
    this.logger.info(`Team settings updated: ${teamId}`)

    return team
  }

  /**
   * List all teams (public)
   */
  listPublicTeams(): Team[] {
    return Array.from(this.teams.values()).filter((t) => t.isPublic)
  }

  /**
   * Get team statistics
   */
  getTeamStats(teamId: string): Record<string, any> | null {
    const team = this.teams.get(teamId)
    if (!team) return null

    const membersByRole = team.members.reduce((acc, m) => {
      acc[m.role] = (acc[m.role] || 0) + 1
      return acc
    }, {} as Record<Role, number>)

    return {
      teamId,
      totalMembers: team.members.length,
      membersByRole,
      createdAt: team.createdAt,
      updatedAt: team.updatedAt,
    }
  }

  // ============ Private helper methods ============

  private addUserTeam(userId: number, teamId: string): void {
    const teams = this.userTeams.get(userId) || []
    if (!teams.includes(teamId)) {
      teams.push(teamId)
      this.userTeams.set(userId, teams)
    }
  }

  private removeUserTeam(userId: number, teamId: string): void {
    const teams = this.userTeams.get(userId) || []
    const index = teams.indexOf(teamId)
    if (index > -1) {
      teams.splice(index, 1)
    }
  }
}

/**
 * Access control
 */
export class AccessControl {
  private roleManager: RoleManager
  private logger = new Logger('AccessControl')

  constructor() {
    this.roleManager = new RoleManager()
  }

  /**
   * Check resource access
   */
  canAccess(
    userRole: Role,
    requiredPermission: Permission,
    resourceOwner?: number,
    currentUserId?: number
  ): boolean {
    // Owner can always access their own resources
    if (resourceOwner && currentUserId && resourceOwner === currentUserId) {
      return true
    }

    return this.roleManager.hasPermission(userRole, requiredPermission)
  }

  /**
   * Enforce access control
   */
  enforceAccess(
    userRole: Role,
    requiredPermission: Permission,
    resourceOwner?: number,
    currentUserId?: number
  ): void {
    if (!this.canAccess(userRole, requiredPermission, resourceOwner, currentUserId)) {
      this.logger.warn(`Access denied: ${userRole} requesting ${requiredPermission}`)
      throw new Error('Access denied')
    }
  }

  /**
   * Get user's effective permissions
   */
  getEffectivePermissions(role: Role): Permission[] {
    return this.roleManager.getPermissions(role)
  }
}

/**
 * Logger helper
 */
class Logger {
  constructor(private context: string) {}

  warn(message: string, metadata?: Record<string, any>) {
    console.warn(`[${this.context}] ${message}`, metadata)
  }

  info(message: string, metadata?: Record<string, any>) {
    console.info(`[${this.context}] ${message}`, metadata)
  }

  error(message: string, error?: Error | Record<string, any>) {
    console.error(`[${this.context}] ${message}`, error)
  }
}

/**
 * Export singletons
 */
export const roleManager = new RoleManager()
export const teamManager = new TeamManager()
export const accessControl = new AccessControl()
