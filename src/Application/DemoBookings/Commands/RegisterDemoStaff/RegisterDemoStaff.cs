using RestRunPlatform.Application.Common.Exceptions;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Security;
using RestRunPlatform.Application.DemoBookings.Commands.UpdateMyDemoProfile;
using RestRunPlatform.Domain.Constants;
using RestRunPlatform.Domain.Entities;

namespace RestRunPlatform.Application.DemoBookings.Commands.RegisterDemoStaff;

/// <summary>Creates a new login with the DemoHost role and a demo host profile with a default Mon-Fri 09:00-17:00 week.</summary>
[Authorize(Policy = Permissions.DemoBookingsManage)]
public record RegisterDemoStaffCommand(string FullName, string Email, string Password, string? DefaultMeetingLink) : IRequest<int>;

/// <summary>Turns an existing user into a demo host (adds the DemoHost role and creates the profile).</summary>
[Authorize(Policy = Permissions.DemoBookingsManage)]
public record LinkExistingUserAsDemoStaffCommand(string Email, string? DefaultMeetingLink) : IRequest<int>;

public class RegisterDemoStaffCommandHandler :
    IRequestHandler<RegisterDemoStaffCommand, int>,
    IRequestHandler<LinkExistingUserAsDemoStaffCommand, int>
{
    private readonly IApplicationDbContext _context;
    private readonly IIdentityService _identityService;

    public RegisterDemoStaffCommandHandler(IApplicationDbContext context, IIdentityService identityService)
    {
        _context = context;
        _identityService = identityService;
    }

    public async Task<int> Handle(RegisterDemoStaffCommand request, CancellationToken cancellationToken)
    {
        var email = request.Email.Trim();
        if (await _identityService.FindUserIdByEmailAsync(email) is not null)
        {
            throw new ConflictException($"A user with email '{email}' already exists. Use 'Link existing user' instead.");
        }

        var (result, userId) = await _identityService.CreateUserAsync(email, request.FullName.Trim(), request.Password, Roles.DemoHost);
        if (!result.Succeeded)
        {
            throw new RestRunPlatform.Application.Common.Exceptions.ValidationException(result.Errors.Select(e => new FluentValidation.Results.ValidationFailure(nameof(request.Password), e)));
        }

        return await CreateProfileAsync(userId, request.FullName.Trim(), email, request.DefaultMeetingLink, cancellationToken);
    }

    public async Task<int> Handle(LinkExistingUserAsDemoStaffCommand request, CancellationToken cancellationToken)
    {
        var email = request.Email.Trim();
        var userId = await _identityService.FindUserIdByEmailAsync(email);
        Guard.Against.NotFound(email, userId, "User");

        if (await _context.DemoStaffProfiles.AnyAsync(p => p.UserId == userId, cancellationToken))
        {
            throw new ConflictException("This user is already a demo host.");
        }

        var roleResult = await _identityService.AddToRoleAsync(userId, Roles.DemoHost);
        if (!roleResult.Succeeded)
        {
            throw new ConflictException(string.Join("; ", roleResult.Errors));
        }

        var contact = await _identityService.GetUserContactAsync(userId);
        var contactEmail = contact?.Email ?? email;
        var name = contact?.FullName is { Length: > 0 } fullName ? fullName : contactEmail;
        return await CreateProfileAsync(userId, name, contactEmail, request.DefaultMeetingLink, cancellationToken);
    }

    private async Task<int> CreateProfileAsync(string userId, string name, string email, string? meetingLink, CancellationToken cancellationToken)
    {
        var profile = new DemoStaffProfile
        {
            UserId = userId,
            DisplayName = name,
            Email = email,
            IsActive = true,
            DefaultMeetingLink = string.IsNullOrWhiteSpace(meetingLink) ? null : meetingLink.Trim()
        };
        profile.ReplaceAvailability(DemoStaffProfile.DefaultWorkingWeek());

        _context.DemoStaffProfiles.Add(profile);
        await _context.SaveChangesAsync(cancellationToken);
        return profile.Id;
    }
}

public class RegisterDemoStaffCommandValidator : AbstractValidator<RegisterDemoStaffCommand>
{
    public RegisterDemoStaffCommandValidator()
    {
        RuleFor(v => v.FullName).NotEmpty().MaximumLength(150);
        RuleFor(v => v.Email).NotEmpty().EmailAddress().MaximumLength(200);
        RuleFor(v => v.Password).NotEmpty().MinimumLength(6);
        RuleFor(v => v.DefaultMeetingLink)
            .MaximumLength(500)
            .Must(UpdateMyDemoProfileCommandValidator.BeHttpUrl).When(v => !string.IsNullOrWhiteSpace(v.DefaultMeetingLink))
            .WithMessage("Meeting link must be a valid http(s) URL.");
    }
}

public class LinkExistingUserAsDemoStaffCommandValidator : AbstractValidator<LinkExistingUserAsDemoStaffCommand>
{
    public LinkExistingUserAsDemoStaffCommandValidator()
    {
        RuleFor(v => v.Email).NotEmpty().MaximumLength(200);
        RuleFor(v => v.DefaultMeetingLink)
            .MaximumLength(500)
            .Must(UpdateMyDemoProfileCommandValidator.BeHttpUrl).When(v => !string.IsNullOrWhiteSpace(v.DefaultMeetingLink))
            .WithMessage("Meeting link must be a valid http(s) URL.");
    }
}
