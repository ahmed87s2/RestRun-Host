using System.Net;
using System.Text;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Moq;
using NUnit.Framework;
using RestRunPlatform.Application.Common.Exceptions;
using RestRunPlatform.Infrastructure.Data;
using RestRunPlatform.Infrastructure.Services.GoogleCalendar;
using Shouldly;

namespace RestRunPlatform.Application.UnitTests.DemoBookings;

public class GoogleCalendarServiceTests
{
    private const string RedirectUri = "https://restrun.test/api/admin/demo/google/callback";

    private sealed class StubHandler(HttpStatusCode status, string body) : HttpMessageHandler
    {
        public int Calls { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Calls++;
            return Task.FromResult(new HttpResponseMessage(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") });
        }
    }

    private static GoogleCalendarService CreateService(StubHandler? handler = null, string? clientId = "client-id")
    {
        var factory = new Mock<IHttpClientFactory>();
        factory.Setup(f => f.CreateClient(It.IsAny<string>()))
            .Returns(() => new HttpClient(handler ?? new StubHandler(HttpStatusCode.InternalServerError, "{}")));

        // The context is never queried in these tests; it only needs to be constructible.
        var context = new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlServer("Server=unused;Database=unused").Options);

        return new GoogleCalendarService(
            context,
            factory.Object,
            Options.Create(new GoogleCalendarOptions { ClientId = clientId, ClientSecret = "secret" }),
            new EphemeralDataProtectionProvider(),
            new GoogleAccessTokenCache(),
            TimeProvider.System,
            NullLogger<GoogleCalendarService>.Instance);
    }

    private static string StateFrom(string authorizationUrl) =>
        QueryHelpers.ParseQuery(new Uri(authorizationUrl).Query)["state"].ToString();

    [Test]
    public void AuthorizationUrlRequestsOfflineCalendarAccess()
    {
        var url = new Uri(CreateService().BuildAuthorizationUrl(RedirectUri, "user-1"));
        var query = QueryHelpers.ParseQuery(url.Query);

        url.GetLeftPart(UriPartial.Path).ShouldBe("https://accounts.google.com/o/oauth2/v2/auth");
        query["client_id"].ToString().ShouldBe("client-id");
        query["redirect_uri"].ToString().ShouldBe(RedirectUri);
        query["access_type"].ToString().ShouldBe("offline");
        query["prompt"].ToString().ShouldBe("consent");
        query["scope"].ToString().ShouldContain("https://www.googleapis.com/auth/calendar.events");
        query["state"].ToString().ShouldNotBeNullOrWhiteSpace();
    }

    [Test]
    public void AuthorizationUrlRequiresConfiguration()
    {
        Should.Throw<ConflictException>(() => CreateService(clientId: null).BuildAuthorizationUrl(RedirectUri, "user-1"));
    }

    [Test]
    public async Task RejectsTamperedState()
    {
        var handler = new StubHandler(HttpStatusCode.OK, "{}");
        var service = CreateService(handler);

        await Should.ThrowAsync<ConflictException>(() => service.CompleteAuthorizationAsync("code", "not-a-valid-state", "user-1", CancellationToken.None));
        handler.Calls.ShouldBe(0);
    }

    [Test]
    public async Task RejectsStateIssuedToAnotherUser()
    {
        var handler = new StubHandler(HttpStatusCode.OK, "{}");
        var service = CreateService(handler);
        var state = StateFrom(service.BuildAuthorizationUrl(RedirectUri, "user-1"));

        await Should.ThrowAsync<ConflictException>(() => service.CompleteAuthorizationAsync("code", state, "user-2", CancellationToken.None));
        handler.Calls.ShouldBe(0);
    }

    [Test]
    public async Task RequiresCalendarScopeToBeGranted()
    {
        var handler = new StubHandler(HttpStatusCode.OK, """{"access_token":"a","refresh_token":"r","expires_in":3600,"scope":"openid email"}""");
        var service = CreateService(handler);
        var state = StateFrom(service.BuildAuthorizationUrl(RedirectUri, "user-1"));

        var ex = await Should.ThrowAsync<ConflictException>(() => service.CompleteAuthorizationAsync("code", state, "user-1", CancellationToken.None));
        ex.Message.ShouldContain("calendar");
    }

    [Test]
    public async Task RequiresRefreshToken()
    {
        var handler = new StubHandler(HttpStatusCode.OK, """{"access_token":"a","expires_in":3600,"scope":"openid email https://www.googleapis.com/auth/calendar.events"}""");
        var service = CreateService(handler);
        var state = StateFrom(service.BuildAuthorizationUrl(RedirectUri, "user-1"));

        var ex = await Should.ThrowAsync<ConflictException>(() => service.CompleteAuthorizationAsync("code", state, "user-1", CancellationToken.None));
        ex.Message.ShouldContain("refresh token");
    }
}
