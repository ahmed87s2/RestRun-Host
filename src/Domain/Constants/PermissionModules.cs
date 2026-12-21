namespace RestRunPlatform.Domain.Constants;

/// <summary>
/// Groups permissions by module for the Roles & Permissions matrix UI.
/// </summary>
public static class PermissionModules
{
    public record PermissionDef(string Value, string Label, string Description);

    public record ModuleDef(string Key, string Name, string Description, PermissionDef[] Permissions);

    public static readonly ModuleDef[] All =
    [
        new ModuleDef(
            "Subscriptions",
            "Subscriptions & Licenses",
            "Manage client business subscriptions, plans, add-ons, and signed POS licenses",
            [
                new PermissionDef(Permissions.SubscriptionsView, "View", "View client subscriptions, license status, and POS config snippets"),
                new PermissionDef(Permissions.SubscriptionsCreate, "Create", "Manually provision new client subscriptions"),
                new PermissionDef(Permissions.SubscriptionsEdit, "Edit", "Update plans, billing dates, branch quotas, and active add-ons"),
                new PermissionDef(Permissions.SubscriptionsSuspend, "Suspend / Reactivate", "Suspend or reactivate client POS access")
            ]),

        new ModuleDef(
            "Settings",
            "Platform Settings & Payments",
            "Manage platform configuration and Yoco / PayFast gateway modes",
            [
                new PermissionDef(Permissions.SettingsView, "View Settings", "Access the platform settings workspace"),
                new PermissionDef(Permissions.SettingsEdit, "Edit Settings", "Update general platform configuration"),
                new PermissionDef(Permissions.SettingsPaymentGateways, "Payment Gateways", "Toggle Yoco and PayFast between Test and Live modes")
            ]),

        new ModuleDef(
            "Users",
            "User Management",
            "Manage RestRun-Host admin and staff accounts",
            [
                new PermissionDef(Permissions.UsersView, "View Users", "View user accounts and assigned roles"),
                new PermissionDef(Permissions.UsersCreate, "Create Users", "Add new admin or staff accounts"),
                new PermissionDef(Permissions.UsersEdit, "Edit Users", "Update profiles, roles, active status, and reset passwords"),
                new PermissionDef(Permissions.UsersDelete, "Delete Users", "Permanently remove user accounts")
            ]),

        new ModuleDef(
            "Roles",
            "Roles & Permissions",
            "Create custom roles and configure the role-permission matrix",
            [
                new PermissionDef(Permissions.RolesView, "View Roles", "View roles and their assigned permissions"),
                new PermissionDef(Permissions.RolesCreate, "Create Roles", "Create custom roles"),
                new PermissionDef(Permissions.RolesEdit, "Edit Permissions", "Rename custom roles and update role permissions"),
                new PermissionDef(Permissions.RolesDelete, "Delete Roles", "Remove custom roles")
            ]),

        new ModuleDef(
            "DemoBookings",
            "Demo Bookings",
            "Manage the demo host team, their calendars, and booked product demos",
            [
                new PermissionDef(Permissions.DemoCalendarManageOwn, "Host Demos", "Manage own demo availability, time off, and assigned demos"),
                new PermissionDef(Permissions.DemoBookingsView, "View All Demos", "View all demo bookings and the demo team"),
                new PermissionDef(Permissions.DemoBookingsManage, "Manage Demo Team", "Register demo hosts, activate/deactivate them, and edit booking settings")
            ])
    ];
}
