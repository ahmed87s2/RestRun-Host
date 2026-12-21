namespace RestRunPlatform.Application.Common.Exceptions;

/// <summary>The request conflicts with the current state of a resource (mapped to HTTP 409).</summary>
public class ConflictException : Exception
{
    public ConflictException(string message) : base(message) { }
}
