using System.Reflection;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Domain.Entities;
using RestRunPlatform.Infrastructure.Identity;
using RestRunPlatform.Infrastructure.Services.GoogleCalendar;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace RestRunPlatform.Infrastructure.Data;

public class ApplicationDbContext : IdentityDbContext<ApplicationUser>, IApplicationDbContext
{
    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : base(options) { }

    public DbSet<TodoList> TodoLists => Set<TodoList>();

    public DbSet<TodoItem> TodoItems => Set<TodoItem>();

    public DbSet<SubscriptionPlan> SubscriptionPlans => Set<SubscriptionPlan>();

    public DbSet<SubscriptionAddon> SubscriptionAddons => Set<SubscriptionAddon>();

    public DbSet<ClientSubscription> ClientSubscriptions => Set<ClientSubscription>();

    public DbSet<SubscriptionPayment> SubscriptionPayments => Set<SubscriptionPayment>();

    public DbSet<DemoStaffProfile> DemoStaffProfiles => Set<DemoStaffProfile>();

    public DbSet<DemoAvailabilityRule> DemoAvailabilityRules => Set<DemoAvailabilityRule>();

    public DbSet<DemoTimeOff> DemoTimeOffs => Set<DemoTimeOff>();

    public DbSet<DemoBooking> DemoBookings => Set<DemoBooking>();

    public DbSet<DemoBookingSettings> DemoBookingSettings => Set<DemoBookingSettings>();

    public DbSet<GoogleCalendarConnection> GoogleCalendarConnections => Set<GoogleCalendarConnection>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        builder.ApplyConfigurationsFromAssembly(Assembly.GetExecutingAssembly());
    }
}
