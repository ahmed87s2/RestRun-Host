using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Security;
using RestRunPlatform.Application.DemoBookings.Common;
using RestRunPlatform.Domain.Constants;

namespace RestRunPlatform.Application.DemoBookings.Commands.UpdateMyDemoProfile;

[Authorize(Policy = Permissions.DemoCalendarManageOwn)]
public record UpdateMyDemoProfileCommand(string? DisplayName, string? DefaultMeetingLink) : IRequest;

public class UpdateMyDemoProfileCommandHandler : IRequestHandler<UpdateMyDemoProfileCommand>
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;

    public UpdateMyDemoProfileCommandHandler(IApplicationDbContext context, IUser user)
    {
        _context = context;
        _user = user;
    }

    public async Task Handle(UpdateMyDemoProfileCommand request, CancellationToken cancellationToken)
    {
        var profile = await CurrentDemoHost.GetAsync(_context, _user, cancellationToken);

        if (!string.IsNullOrWhiteSpace(request.DisplayName))
        {
            profile.DisplayName = request.DisplayName.Trim();
        }

        profile.DefaultMeetingLink = string.IsNullOrWhiteSpace(request.DefaultMeetingLink) ? null : request.DefaultMeetingLink.Trim();
        await _context.SaveChangesAsync(cancellationToken);
    }
}

public class UpdateMyDemoProfileCommandValidator : AbstractValidator<UpdateMyDemoProfileCommand>
{
    public UpdateMyDemoProfileCommandValidator()
    {
        RuleFor(v => v.DisplayName).MaximumLength(150);
        RuleFor(v => v.DefaultMeetingLink)
            .MaximumLength(500)
            .Must(BeHttpUrl).When(v => !string.IsNullOrWhiteSpace(v.DefaultMeetingLink))
            .WithMessage("Meeting link must be a valid http(s) URL.");
    }

    internal static bool BeHttpUrl(string? value) =>
        Uri.TryCreate(value?.Trim(), UriKind.Absolute, out var uri) && (uri.Scheme == Uri.UriSchemeHttps || uri.Scheme == Uri.UriSchemeHttp);
}
