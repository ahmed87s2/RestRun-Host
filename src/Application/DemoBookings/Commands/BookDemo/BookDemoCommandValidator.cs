namespace RestRunPlatform.Application.DemoBookings.Commands.BookDemo;

public class BookDemoCommandValidator : AbstractValidator<BookDemoCommand>
{
    public BookDemoCommandValidator()
    {
        RuleFor(v => v.StartUtc).NotEmpty();
        RuleFor(v => v.VisitorName).NotEmpty().MaximumLength(150);
        RuleFor(v => v.VisitorEmail).NotEmpty().EmailAddress().MaximumLength(200);
        RuleFor(v => v.VisitorPhone).MaximumLength(50);
        RuleFor(v => v.BusinessName).MaximumLength(200);
        RuleFor(v => v.BusinessType).MaximumLength(100);
        RuleFor(v => v.Branches).InclusiveBetween(1, 1000).When(v => v.Branches.HasValue);
        RuleFor(v => v.Notes).MaximumLength(1000);
        RuleFor(v => v.Website).Empty().WithMessage("Invalid submission.");
    }
}
