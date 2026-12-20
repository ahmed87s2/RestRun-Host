import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  PermissionModule,
  PlatformApiService,
  RoleItem,
  UserManagementItem
} from '../../platform-api.service';
import { AuthService } from '../../../api-authorization/auth.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  selector: 'app-admin-users',
  template: `
    <div class="um-wrap">
      <header class="um-header">
        <div>
          <h1>Users &amp; Roles</h1>
          <p class="muted">Manage control-plane user accounts, custom roles, and granular permission matrices.</p>
        </div>
        <div class="um-header-actions">
          @if (activeTab() === 'users' && canCreateUsers) {
            <button type="button" (click)="openCreateUser()">+ Add User</button>
          }
          @if (activeTab() === 'roles' && canCreateRoles) {
            <button type="button" (click)="openCreateRole()">+ Add Role</button>
          }
        </div>
      </header>

      @if (error()) {
        <div class="um-alert error">{{ error() }}</div>
      }
      @if (success()) {
        <div class="um-alert success">{{ success() }}</div>
      }

      <!-- Tabs -->
      <div class="um-tabs" role="tablist">
        @if (canViewUsers) {
          <button
            type="button"
            role="tab"
            class="tab-btn"
            [class.active]="activeTab() === 'users'"
            (click)="setTab('users')"
          >
            Users ({{ users().length }})
          </button>
        }
        @if (canViewRoles) {
          <button
            type="button"
            role="tab"
            class="tab-btn"
            [class.active]="activeTab() === 'roles'"
            (click)="setTab('roles')"
          >
            Roles &amp; Permissions ({{ roles().length }})
          </button>
        }
      </div>

      @if (loading()) {
        <p aria-busy="true">Loading...</p>
      }

      <!-- ═══ USERS TAB ═══ -->
      @if (!loading() && activeTab() === 'users' && canViewUsers) {
        <article class="um-card">
          <div class="um-toolbar">
            <input
              type="search"
              placeholder="Search by name, email, or role..."
              [ngModel]="userSearch()"
              (ngModelChange)="userSearch.set($event)"
            />
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Email / Username</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (u of filteredUsers(); track u.id) {
                  <tr>
                    <td>
                      <div class="user-cell">
                        <span class="avatar">{{ (u.fullName || u.email || u.userName || '?')[0].toUpperCase() }}</span>
                        <div>
                          <strong>{{ u.fullName || '—' }}</strong>
                          @if (u.id === auth.profileSnapshot?.id) {
                            <span class="you-pill">You</span>
                          }
                        </div>
                      </div>
                    </td>
                    <td>
                      <div>{{ u.email }}</div>
                      @if (u.userName && u.userName !== u.email) {
                        <small class="muted">{{ u.userName }}</small>
                      }
                    </td>
                    <td>
                      <span class="role-badge" [class]="getRoleBadgeClass(u.roles[0])">
                        {{ u.roles[0] || 'Unassigned' }}
                      </span>
                    </td>
                    <td>
                      <span class="status-pill" [class.active]="u.isActive" [class.inactive]="!u.isActive">
                        {{ u.isActive ? 'Active' : 'Inactive' }}
                      </span>
                    </td>
                    <td>
                      <div class="row-actions">
                        @if (canEditUsers) {
                          <button type="button" class="surface-btn sm" (click)="openEditUser(u)">Edit</button>
                          <button type="button" class="surface-btn sm" (click)="openResetPassword(u)">Password</button>
                          @if (u.id !== auth.profileSnapshot?.id) {
                            <button type="button" class="surface-btn sm" (click)="toggleActive(u)">
                              {{ u.isActive ? 'Deactivate' : 'Activate' }}
                            </button>
                          }
                        }
                        @if (canDeleteUsers && u.id !== auth.profileSnapshot?.id) {
                          <button type="button" class="danger-btn sm" (click)="deleteUser(u)">Delete</button>
                        }
                      </div>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="5" class="muted empty-row">No users match your search.</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </article>
      }

      <!-- ═══ ROLES & PERMISSIONS TAB ═══ -->
      @if (!loading() && activeTab() === 'roles' && canViewRoles) {
        <div class="roles-grid">
          @for (role of roles(); track role.id) {
            <article class="role-card">
              <div class="role-card-head">
                <div class="role-title-wrap">
                  <span class="role-badge" [class]="getRoleBadgeClass(role.name)">{{ role.name }}</span>
                  @if (role.isBuiltIn) {
                    <span class="built-in-tag">Built-in</span>
                  }
                </div>
                <span class="perm-count">{{ role.permissionCount }} permissions</span>
              </div>

              <div class="perm-preview">
                @for (perm of role.permissions.slice(0, 6); track perm) {
                  <span class="perm-chip">{{ perm }}</span>
                }
                @if (role.permissions.length > 6) {
                  <span class="perm-chip more">+{{ role.permissions.length - 6 }} more</span>
                }
                @if (role.permissions.length === 0) {
                  <span class="perm-chip none">No permissions assigned</span>
                }
              </div>

              <div class="role-card-foot">
                @if (canEditRoles) {
                  <button type="button" class="surface-btn sm" (click)="openEditRole(role)">Edit Permissions</button>
                }
                @if (canDeleteRoles && !role.isBuiltIn) {
                  <button type="button" class="danger-btn sm" (click)="deleteRole(role)">Delete</button>
                }
              </div>
            </article>
          }
        </div>
      }

      <!-- ═══ CREATE / EDIT USER MODAL ═══ -->
      @if (userModalOpen()) {
        <div class="modal-backdrop" (click)="closeUserModal()">
          <article class="modal-box" (click)="$event.stopPropagation()">
            <header class="modal-head">
              <h3>{{ editingUser() ? 'Edit User' : 'Add New User' }}</h3>
              <button type="button" class="surface-btn sm" (click)="closeUserModal()">✕</button>
            </header>

            <form (ngSubmit)="saveUser()">
              <label>
                Full Name
                <input type="text" [(ngModel)]="userForm.fullName" name="fullName" placeholder="e.g. Sarah Jenkins" required />
              </label>

              <label>
                Email
                <input type="email" [(ngModel)]="userForm.email" name="email" placeholder="sarah@restrun.co.za" required />
              </label>

              @if (!editingUser()) {
                <label>
                  Password
                  <input type="password" [(ngModel)]="userForm.password" name="password" placeholder="Min 6 chars, upper, lower, digit, symbol" required />
                </label>
              }

              <label>
                Role
                <select [(ngModel)]="userForm.role" name="role" required>
                  @for (r of roles(); track r.id) {
                    <option [value]="r.name">{{ r.name }}</option>
                  }
                </select>
              </label>

              <div class="modal-actions">
                <button type="button" class="surface-btn" (click)="closeUserModal()">Cancel</button>
                <button type="submit" [disabled]="saving()">{{ saving() ? 'Saving...' : (editingUser() ? 'Save Changes' : 'Create User') }}</button>
              </div>
            </form>
          </article>
        </div>
      }

      <!-- ═══ RESET PASSWORD MODAL ═══ -->
      @if (passwordModalUser(); as target) {
        <div class="modal-backdrop" (click)="passwordModalUser.set(null)">
          <article class="modal-box" (click)="$event.stopPropagation()">
            <header class="modal-head">
              <h3>Reset Password — {{ target.fullName || target.email }}</h3>
              <button type="button" class="surface-btn sm" (click)="passwordModalUser.set(null)">✕</button>
            </header>

            <form (ngSubmit)="submitResetPassword()">
              <label>
                New Password
                <input type="password" [(ngModel)]="newPassword" name="newPassword" placeholder="Enter new password" required />
              </label>

              <div class="modal-actions">
                <button type="button" class="surface-btn" (click)="passwordModalUser.set(null)">Cancel</button>
                <button type="submit" [disabled]="saving()">{{ saving() ? 'Updating...' : 'Reset Password' }}</button>
              </div>
            </form>
          </article>
        </div>
      }

      <!-- ═══ CREATE / EDIT ROLE & PERMISSION MATRIX MODAL ═══ -->
      @if (roleModalOpen()) {
        <div class="modal-backdrop" (click)="closeRoleModal()">
          <article class="modal-box modal-wide" (click)="$event.stopPropagation()">
            <header class="modal-head">
              <h3>{{ editingRole() ? 'Edit Role & Permissions' : 'Create Custom Role' }}</h3>
              <button type="button" class="surface-btn sm" (click)="closeRoleModal()">✕</button>
            </header>

            <form (ngSubmit)="saveRole()">
              <label>
                Role Name
                <input
                  type="text"
                  [(ngModel)]="roleFormName"
                  name="roleName"
                  placeholder="e.g. Finance Auditor"
                  [disabled]="!!editingRole()?.isBuiltIn"
                  required
                />
              </label>

              <div class="matrix-toolbar">
                <span class="muted"><strong>{{ selectedPermissions().size }}</strong> permission(s) selected</span>
                <div class="matrix-bulk">
                  <button type="button" class="surface-btn sm" (click)="selectAllPermissions()">Select All</button>
                  <button type="button" class="surface-btn sm" (click)="clearAllPermissions()">Clear All</button>
                </div>
              </div>

              <div class="matrix-grid">
                @for (mod of permissionModules(); track mod.key) {
                  <div class="matrix-module">
                    <div class="matrix-mod-head">
                      <div>
                        <strong>{{ mod.name }}</strong>
                        <small class="muted">{{ mod.description }}</small>
                      </div>
                      <button type="button" class="surface-btn xs" (click)="toggleModule(mod)">
                        {{ isModuleFullySelected(mod) ? 'Clear' : 'All' }}
                      </button>
                    </div>

                    <div class="matrix-perms">
                      @for (p of mod.permissions; track p.value) {
                        <label class="perm-check">
                          <input
                            type="checkbox"
                            [checked]="selectedPermissions().has(p.value)"
                            (change)="togglePermission(p.value)"
                          />
                          <span>
                            <strong>{{ p.label }}</strong>
                            <small class="muted">{{ p.description }}</small>
                          </span>
                        </label>
                      }
                    </div>
                  </div>
                }
              </div>

              <div class="modal-actions">
                <button type="button" class="surface-btn" (click)="closeRoleModal()">Cancel</button>
                <button type="submit" [disabled]="saving()">{{ saving() ? 'Saving...' : 'Save Role & Permissions' }}</button>
              </div>
            </form>
          </article>
        </div>
      }
    </div>
  `,
  styles: [`
    .um-wrap { max-width: 1180px; margin: 2rem auto; padding: 0 1rem 4rem; }
    .um-header { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.25rem; }
    .um-header h1 { margin: 0 0 0.25rem; }
    .um-header-actions button { margin: 0; }
    .muted { color: var(--pico-muted-color); }

    .um-alert { padding: 0.65rem 0.95rem; border-radius: 10px; margin-bottom: 1rem; font-size: 0.88rem; font-weight: 600; }
    .um-alert.error { background: rgba(220, 38, 38, 0.1); border: 1px solid rgba(220, 38, 38, 0.35); color: #dc2626; }
    .um-alert.success { background: rgba(22, 163, 74, 0.12); border: 1px solid rgba(22, 163, 74, 0.35); color: #15803d; }

    .um-tabs { display: flex; gap: 0.5rem; margin-bottom: 1.25rem; flex-wrap: wrap; }
    .um-tabs .tab-btn { margin: 0; padding: 0.52rem 1rem; border-radius: 10px; font-weight: 600; font-size: 0.9rem; }

    .um-card {
      margin: 0;
      padding: 1.25rem;
      border-radius: 16px;
      border: 1px solid var(--restrun-border);
      background: var(--restrun-surface);
    }
    .um-toolbar { margin-bottom: 0.9rem; max-width: 360px; }
    .um-toolbar input { margin: 0; }
    .table-wrap { overflow-x: auto; }
    .empty-row { text-align: center; padding: 1.5rem 0; }

    .user-cell { display: flex; align-items: center; gap: 0.65rem; }
    .avatar {
      width: 34px;
      height: 34px;
      border-radius: 999px;
      background: rgba(234, 88, 12, 0.15);
      color: var(--pico-primary);
      font-weight: 800;
      font-size: 0.88rem;
      display: grid;
      place-items: center;
      flex-shrink: 0;
    }
    .you-pill {
      margin-left: 0.4rem;
      font-size: 0.7rem;
      font-weight: 700;
      padding: 0.12rem 0.45rem;
      border-radius: 999px;
      background: rgba(234, 88, 12, 0.14);
      color: var(--pico-primary);
    }

    .role-badge {
      display: inline-block;
      font-size: 0.76rem;
      font-weight: 700;
      padding: 0.22rem 0.6rem;
      border-radius: 999px;
      border: 1px solid var(--restrun-border);
      background: var(--pico-background-color);
    }
    .role-badge.admin { background: rgba(234, 88, 12, 0.14); color: #c2410c; border-color: rgba(234, 88, 12, 0.35); }
    .role-badge.billing { background: rgba(37, 99, 235, 0.12); color: #1d4ed8; border-color: rgba(37, 99, 235, 0.3); }
    .role-badge.support { background: rgba(22, 163, 74, 0.12); color: #15803d; border-color: rgba(22, 163, 74, 0.3); }

    .status-pill { font-size: 0.76rem; font-weight: 700; padding: 0.2rem 0.55rem; border-radius: 999px; }
    .status-pill.active { background: rgba(22, 163, 74, 0.12); color: #15803d; }
    .status-pill.inactive { background: rgba(220, 38, 38, 0.12); color: #dc2626; }

    .row-actions { display: flex; gap: 0.4rem; flex-wrap: wrap; }
    .sm { margin: 0; padding: 0.32rem 0.65rem; font-size: 0.8rem; border-radius: 8px; font-weight: 600; }
    .xs { margin: 0; padding: 0.22rem 0.55rem; font-size: 0.75rem; border-radius: 7px; font-weight: 600; }
    .danger-btn {
      background: rgba(220, 38, 38, 0.1);
      color: #dc2626;
      border: 1px solid rgba(220, 38, 38, 0.35);
      cursor: pointer;
    }
    .danger-btn:hover { background: rgba(220, 38, 38, 0.18); }

    /* Roles Grid */
    .roles-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); gap: 1rem; }
    .role-card {
      margin: 0;
      padding: 1.2rem;
      border-radius: 14px;
      border: 1px solid var(--restrun-border);
      background: var(--restrun-surface);
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
    }
    .role-card-head { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
    .role-title-wrap { display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap; }
    .built-in-tag {
      font-size: 0.68rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 0.15rem 0.45rem;
      border-radius: 6px;
      background: var(--pico-background-color);
      border: 1px solid var(--restrun-border);
      color: var(--pico-muted-color);
    }
    .perm-count { font-size: 0.78rem; font-weight: 600; color: var(--pico-muted-color); }
    .perm-preview { display: flex; flex-wrap: wrap; gap: 0.35rem; min-height: 2.2rem; }
    .perm-chip {
      font-size: 0.72rem;
      font-family: "JetBrains Mono", monospace;
      padding: 0.16rem 0.48rem;
      border-radius: 6px;
      background: var(--pico-background-color);
      border: 1px solid var(--restrun-border);
    }
    .perm-chip.more { font-family: inherit; font-weight: 600; color: var(--pico-primary); }
    .perm-chip.none { font-family: inherit; color: var(--pico-muted-color); }
    .role-card-foot { display: flex; gap: 0.5rem; justify-content: flex-end; padding-top: 0.5rem; border-top: 1px solid var(--restrun-border); }

    /* Modal */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.55);
      backdrop-filter: blur(4px);
      display: grid;
      place-items: center;
      padding: 1rem;
      z-index: 1000;
    }
    .modal-box {
      width: 100%;
      max-width: 480px;
      max-height: 90vh;
      overflow-y: auto;
      margin: 0;
      padding: 1.4rem;
      border-radius: 16px;
      border: 1px solid var(--restrun-border);
      background: var(--restrun-surface);
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.25);
    }
    .modal-wide { max-width: 780px; }
    .modal-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
    .modal-head h3 { margin: 0; font-size: 1.15rem; }
    .modal-actions { display: flex; justify-content: flex-end; gap: 0.6rem; margin-top: 1.25rem; }
    .modal-actions button { margin: 0; }

    /* Permission Matrix */
    .matrix-toolbar { display: flex; justify-content: space-between; align-items: center; margin: 0.75rem 0; flex-wrap: wrap; gap: 0.5rem; }
    .matrix-bulk { display: flex; gap: 0.4rem; }
    .matrix-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.85rem; }
    @media (max-width: 700px) { .matrix-grid { grid-template-columns: 1fr; } }
    .matrix-module {
      border: 1px solid var(--restrun-border);
      border-radius: 12px;
      padding: 0.85rem;
      background: var(--pico-background-color);
    }
    .matrix-mod-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 0.5rem;
      padding-bottom: 0.6rem;
      margin-bottom: 0.6rem;
      border-bottom: 1px solid var(--restrun-border);
    }
    .matrix-mod-head strong { display: block; font-size: 0.9rem; }
    .matrix-mod-head small { display: block; font-size: 0.76rem; }
    .matrix-perms { display: flex; flex-direction: column; gap: 0.5rem; }
    .perm-check {
      display: flex;
      align-items: flex-start;
      gap: 0.55rem;
      margin: 0;
      cursor: pointer;
    }
    .perm-check input { margin-top: 0.2rem; flex-shrink: 0; }
    .perm-check strong { display: block; font-size: 0.84rem; line-height: 1.2; }
    .perm-check small { display: block; font-size: 0.75rem; line-height: 1.25; }
  `]
})
export class AdminUsersComponent implements OnInit {
  readonly activeTab = signal<'users' | 'roles'>('users');
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);

  readonly users = signal<UserManagementItem[]>([]);
  readonly roles = signal<RoleItem[]>([]);
  readonly permissionModules = signal<PermissionModule[]>([]);
  readonly userSearch = signal('');

  readonly filteredUsers = computed(() => {
    const q = this.userSearch().trim().toLowerCase();
    if (!q) return this.users();
    return this.users().filter(u =>
      (u.fullName || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.userName || '').toLowerCase().includes(q) ||
      u.roles.some(r => r.toLowerCase().includes(q))
    );
  });

  // User modal
  readonly userModalOpen = signal(false);
  readonly editingUser = signal<UserManagementItem | null>(null);
  userForm = { fullName: '', email: '', password: '', role: 'Administrator' };

  // Reset password modal
  readonly passwordModalUser = signal<UserManagementItem | null>(null);
  newPassword = '';

  // Role modal
  readonly roleModalOpen = signal(false);
  readonly editingRole = signal<RoleItem | null>(null);
  roleFormName = '';
  readonly selectedPermissions = signal<Set<string>>(new Set());

  constructor(private api: PlatformApiService, public auth: AuthService) {}

  get canViewUsers(): boolean { return this.auth.hasPermission('Users.View'); }
  get canCreateUsers(): boolean { return this.auth.hasPermission('Users.Create'); }
  get canEditUsers(): boolean { return this.auth.hasPermission('Users.Edit'); }
  get canDeleteUsers(): boolean { return this.auth.hasPermission('Users.Delete'); }

  get canViewRoles(): boolean { return this.auth.hasPermission('Roles.View'); }
  get canCreateRoles(): boolean { return this.auth.hasPermission('Roles.Create'); }
  get canEditRoles(): boolean { return this.auth.hasPermission('Roles.Edit'); }
  get canDeleteRoles(): boolean { return this.auth.hasPermission('Roles.Delete'); }

  ngOnInit(): void {
    if (!this.canViewUsers && this.canViewRoles) {
      this.activeTab.set('roles');
    }
    this.loadAll();
  }

  setTab(tab: 'users' | 'roles'): void {
    this.activeTab.set(tab);
    this.clearMessages();
  }

  loadAll(): void {
    this.loading.set(true);
    let pending = 0;
    const done = () => {
      pending--;
      if (pending <= 0) this.loading.set(false);
    };

    if (this.canViewUsers) {
      pending++;
      this.api.getUsers().subscribe({
        next: list => { this.users.set(list); done(); },
        error: () => { this.error.set('Failed to load users.'); done(); }
      });
    }

    if (this.canViewRoles) {
      pending += 2;
      this.api.getRoles().subscribe({
        next: list => { this.roles.set(list); done(); },
        error: () => { this.error.set('Failed to load roles.'); done(); }
      });
      this.api.getPermissionCatalog().subscribe({
        next: mods => { this.permissionModules.set(mods); done(); },
        error: () => { done(); }
      });
    }

    if (pending === 0) {
      this.loading.set(false);
    }
  }

  getRoleBadgeClass(role?: string): string {
    const r = (role || '').toLowerCase();
    if (r === 'administrator') return 'role-badge admin';
    if (r === 'billingmanager') return 'role-badge billing';
    if (r === 'support') return 'role-badge support';
    return 'role-badge';
  }

  // ── User CRUD ──
  openCreateUser(): void {
    this.clearMessages();
    this.editingUser.set(null);
    this.userForm = {
      fullName: '',
      email: '',
      password: '',
      role: this.roles()[0]?.name || 'Administrator'
    };
    this.userModalOpen.set(true);
  }

  openEditUser(u: UserManagementItem): void {
    this.clearMessages();
    this.editingUser.set(u);
    this.userForm = {
      fullName: u.fullName || '',
      email: u.email || '',
      password: '',
      role: u.roles[0] || this.roles()[0]?.name || 'Administrator'
    };
    this.userModalOpen.set(true);
  }

  closeUserModal(): void {
    this.userModalOpen.set(false);
  }

  saveUser(): void {
    this.clearMessages();
    this.saving.set(true);
    const editing = this.editingUser();

    if (editing) {
      this.api.updateUser(editing.id, {
        fullName: this.userForm.fullName,
        email: this.userForm.email,
        role: this.userForm.role
      }).subscribe({
        next: () => {
          this.saving.set(false);
          this.userModalOpen.set(false);
          this.success.set('User updated successfully.');
          this.loadAll();
        },
        error: err => {
          this.saving.set(false);
          this.error.set(this.extractError(err, 'Failed to update user.'));
        }
      });
    } else {
      this.api.createUser({
        userName: this.userForm.email,
        email: this.userForm.email,
        fullName: this.userForm.fullName,
        password: this.userForm.password,
        role: this.userForm.role
      }).subscribe({
        next: () => {
          this.saving.set(false);
          this.userModalOpen.set(false);
          this.success.set('User created successfully.');
          this.loadAll();
        },
        error: err => {
          this.saving.set(false);
          this.error.set(this.extractError(err, 'Failed to create user.'));
        }
      });
    }
  }

  openResetPassword(u: UserManagementItem): void {
    this.clearMessages();
    this.newPassword = '';
    this.passwordModalUser.set(u);
  }

  submitResetPassword(): void {
    const target = this.passwordModalUser();
    if (!target) return;
    this.saving.set(true);
    this.api.resetUserPassword(target.id, this.newPassword).subscribe({
      next: () => {
        this.saving.set(false);
        this.passwordModalUser.set(null);
        this.success.set(`Password reset for ${target.fullName || target.email}.`);
      },
      error: err => {
        this.saving.set(false);
        this.error.set(this.extractError(err, 'Failed to reset password.'));
      }
    });
  }

  toggleActive(u: UserManagementItem): void {
    this.clearMessages();
    this.api.toggleUserActive(u.id).subscribe({
      next: () => {
        this.success.set(`User ${u.isActive ? 'deactivated' : 'activated'}.`);
        this.loadAll();
      },
      error: err => this.error.set(this.extractError(err, 'Failed to toggle user status.'))
    });
  }

  deleteUser(u: UserManagementItem): void {
    if (!confirm(`Permanently delete user "${u.fullName || u.email}"?`)) return;
    this.clearMessages();
    this.api.deleteUser(u.id).subscribe({
      next: () => {
        this.success.set('User deleted.');
        this.loadAll();
      },
      error: err => this.error.set(this.extractError(err, 'Failed to delete user.'))
    });
  }

  // ── Roles & Permission Matrix ──
  openCreateRole(): void {
    this.clearMessages();
    this.editingRole.set(null);
    this.roleFormName = '';
    this.selectedPermissions.set(new Set());
    this.roleModalOpen.set(true);
  }

  openEditRole(role: RoleItem): void {
    this.clearMessages();
    this.editingRole.set(role);
    this.roleFormName = role.name;
    this.selectedPermissions.set(new Set(role.permissions));
    this.roleModalOpen.set(true);
  }

  closeRoleModal(): void {
    this.roleModalOpen.set(false);
  }

  togglePermission(perm: string): void {
    const next = new Set(this.selectedPermissions());
    if (next.has(perm)) next.delete(perm);
    else next.add(perm);
    this.selectedPermissions.set(next);
  }

  isModuleFullySelected(mod: PermissionModule): boolean {
    const set = this.selectedPermissions();
    return mod.permissions.every(p => set.has(p.value));
  }

  toggleModule(mod: PermissionModule): void {
    const next = new Set(this.selectedPermissions());
    const allSelected = this.isModuleFullySelected(mod);
    for (const p of mod.permissions) {
      if (allSelected) next.delete(p.value);
      else next.add(p.value);
    }
    this.selectedPermissions.set(next);
  }

  selectAllPermissions(): void {
    const next = new Set<string>();
    for (const mod of this.permissionModules()) {
      for (const p of mod.permissions) next.add(p.value);
    }
    this.selectedPermissions.set(next);
  }

  clearAllPermissions(): void {
    this.selectedPermissions.set(new Set());
  }

  saveRole(): void {
    this.clearMessages();
    this.saving.set(true);
    const perms = Array.from(this.selectedPermissions());
    const editing = this.editingRole();

    if (editing) {
      const savePerms = () => {
        this.api.updateRolePermissions(editing.id, perms).subscribe({
          next: () => {
            this.saving.set(false);
            this.roleModalOpen.set(false);
            this.success.set(`Permissions updated for "${this.roleFormName}".`);
            this.loadAll();
          },
          error: err => {
            this.saving.set(false);
            this.error.set(this.extractError(err, 'Failed to update role permissions.'));
          }
        });
      };

      if (!editing.isBuiltIn && this.roleFormName.trim() !== editing.name) {
        this.api.updateRole(editing.id, this.roleFormName.trim()).subscribe({
          next: () => savePerms(),
          error: err => {
            this.saving.set(false);
            this.error.set(this.extractError(err, 'Failed to rename role.'));
          }
        });
      } else {
        savePerms();
      }
    } else {
      this.api.createRole({ name: this.roleFormName.trim(), permissions: perms }).subscribe({
        next: () => {
          this.saving.set(false);
          this.roleModalOpen.set(false);
          this.success.set(`Role "${this.roleFormName.trim()}" created.`);
          this.loadAll();
        },
        error: err => {
          this.saving.set(false);
          this.error.set(this.extractError(err, 'Failed to create role.'));
        }
      });
    }
  }

  deleteRole(role: RoleItem): void {
    if (!confirm(`Delete custom role "${role.name}"?`)) return;
    this.clearMessages();
    this.api.deleteRole(role.id).subscribe({
      next: () => {
        this.success.set(`Role "${role.name}" deleted.`);
        this.loadAll();
      },
      error: err => this.error.set(this.extractError(err, 'Failed to delete role.'))
    });
  }

  private clearMessages(): void {
    this.error.set(null);
    this.success.set(null);
  }

  private extractError(err: { error?: unknown }, fallback: string): string {
    if (Array.isArray(err?.error)) return err.error.join(' ');
    if (typeof err?.error === 'string' && err.error.trim()) return err.error;
    return fallback;
  }
}
