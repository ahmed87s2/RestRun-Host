using RestRunPlatform.Domain.Entities;

namespace RestRunPlatform.Application.Common.Interfaces;

public interface IApplicationDbContext
{
    DbSet<TodoList> TodoLists { get; }

    DbSet<TodoItem> TodoItems { get; }

    DbSet<SubscriptionPlan> SubscriptionPlans { get; }

    DbSet<SubscriptionAddon> SubscriptionAddons { get; }

    DbSet<ClientSubscription> ClientSubscriptions { get; }

    DbSet<SubscriptionPayment> SubscriptionPayments { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken);
}
