# Project: Self-hosted Calendar Synchronization Platform

You are a senior software architect and full-stack engineer tasked with designing and implementing a self-hosted calendar synchronization platform inspired by keeper.sh.

The goal is to create a reliable, flexible, privacy-conscious application that synchronizes calendars across multiple providers without requiring all connected accounts to support the same authentication methods or capabilities.

## Phase 1: Feasibility Analysis

Before scaffolding the project, writing implementation code, or making architectural decisions, investigate the technical limitations of the supported calendar providers.

Use current official documentation and verify assumptions. Clearly distinguish between technically possible, officially supported, unsupported, and administrator-dependent capabilities.

### Real-world use case

Consider the following scenario:

- I have a private Google account over which I have full control. I can configure OAuth applications, grant permissions, and authorize calendar read/write access.
- I have a corporate Microsoft Outlook / Microsoft 365 account.
- I cannot create or manage app registrations within my employer's Microsoft Entra ID tenant.
- I cannot assume that my employer will grant administrator consent or modify tenant policies.
- In keeper.sh, I currently connect my Outlook calendar through a published ICS/iCal feed, making it read-only.
- I synchronize my work appointments to my personal Google Calendar so my family knows when I am busy.
- Ideally, I would also synchronize selected private appointments into my work calendar, provided this is technically possible without administrative access.

Investigate:

- Google Calendar API capabilities and OAuth requirements.
- Microsoft Graph API capabilities and Entra ID requirements.
- Single-tenant versus multi-tenant application registrations.
- Delegated permissions, user consent, and administrator consent.
- Whether a self-hosted application can access corporate calendars through an externally registered OAuth application.
- Whether CalDAV, Exchange, or other officially supported interfaces provide viable alternatives.
- Published ICS/iCal feed capabilities, limitations, and refresh delays.
- OAuth token expiration, refresh, revocation, and reauthorization.
- Provider quotas, rate limits, webhooks, and incremental synchronization.
- Restrictions affecting self-hosted deployments and custom domains.

Produce a provider capability matrix covering:

- Authentication methods
- Calendar discovery
- Event reading
- Event creation
- Event modification
- Event deletion
- Incremental synchronization
- Push notifications
- Recurring events
- Event colors
- Availability information
- Administrator requirements

Do not rely on undocumented APIs, credential scraping, browser automation, or mechanisms intended to circumvent corporate security policies.

Identify which limitations can be addressed through application architecture and which are inherent to the provider.

Present your findings and discuss unresolved decisions with me before proceeding with implementation.

## Functional Requirements

### 1. Authentication and User Management

Support application authentication through OAuth 2.0 / OpenID Connect.

Initial identity providers:

- Google
- Microsoft
- Authelia
- Generic OIDC providers

Requirements:

- Support multiple users.
- Strictly isolate each user's accounts, calendars, synchronization configurations, credentials, and logs.
- Allow administrators to configure supported identity providers.
- Support disabling public registration.
- Support account allowlists and configurable access restrictions.
- Securely manage sessions.

Application authentication must be independent of calendar provider authentication.

For example, a user authenticated through Authelia must be able to connect multiple Google and Microsoft calendar accounts independently.

### 2. Calendar Accounts and Providers

Allow users to connect any number of calendar accounts, including multiple accounts from the same provider.

Initial calendar providers:

- Google Calendar
- Microsoft Outlook / Microsoft 365
- ICS/iCal feeds

Evaluate additional providers:

- CalDAV
- Apple iCloud
- Other standards-compliant calendar services

Each provider should expose its actual capabilities rather than assuming every calendar supports the same operations.

Requirements:

- Discover available calendars where supported.
- Display calendar names, colors, permissions, and availability.
- Distinguish between read-only and writable calendars.
- Support adding, removing, reconnecting, and reauthorizing accounts.
- Display connection health and authentication errors.
- Support authenticated ICS feeds where applicable.
- Securely store access tokens, refresh tokens, and private feed URLs.

Design a provider abstraction that makes adding new calendar providers straightforward without introducing unnecessary abstraction or complexity.

### 3. Synchronization Rules

Allow users to define arbitrary N:M calendar synchronization mappings.

Examples:

- One Outlook calendar to multiple Google calendars.
- Multiple Google calendars to one destination calendar.
- Multiple accounts from different providers to multiple destinations.
- Bidirectional synchronization where supported.

Synchronization must be directional by default. Bidirectional synchronization may be represented by two independent directional rules, provided synchronization loops are prevented.

Each synchronization rule should independently define:

- Source calendar(s)
- Destination calendar(s)
- Enabled/disabled state
- Synchronization interval
- Synchronization time window
- Event transformation settings
- Inclusion and exclusion filters
- Update behavior
- Deletion behavior
- Conflict resolution behavior

Allow users to manually trigger synchronization, pause rules, and preview the effects of configuration changes.

Prevent invalid mappings, including configurations that attempt to write to read-only calendars.

### 4. Event Transformation

Use keeper.sh as a functional reference, but extend its customization capabilities.

Support configurable transformations for:

- Event title
- Description
- Location
- Visibility and privacy
- Busy/free status
- Event color, including Google Calendar's provider-specific event colors
- Categories
- Reminders
- Attendees and organizer information
- Conference links
- All-day events
- Event duration
- Time offsets

Support different synchronization modes, including:

- Full event details
- Busy-only events
- Custom event titles
- Selectively copied event properties

Example:

An Outlook event named "Confidential customer meeting" can be synchronized to Google Calendar as:

- Title: Work
- Color: Red
- Availability: Busy
- Description: Empty
- Location: Empty
- Attendees: None

Provider-specific settings should only be available when supported by the selected destination.

Clearly communicate any lossy transformations between providers.

Never send invitations or notifications to attendees as an unintended side effect of synchronization.

### 5. Inclusion and Exclusion Rules

Use keeper.sh as a reference for filtering capabilities.

Support filtering events by:

- Title
- Description
- Location
- Organizer
- Attendees
- Categories
- Event color
- Busy/free status
- Event duration
- Visibility
- All-day status
- Recurrence
- Date and time
- Day of the week
- Event response status

Support matching operators where appropriate:

- Equals
- Does not equal
- Contains
- Does not contain
- Starts with
- Ends with
- Regular expression
- Greater than / less than

Allow combining conditions using AND/OR logic.

Define deterministic behavior when multiple rules match the same event.

Provide a filter preview using actual source calendar events so users can verify which events would be synchronized before enabling a rule.

### 6. Synchronization Engine

The synchronization engine is the most critical component of the application.

Prioritize correctness, idempotency, reliability, and data integrity over feature count.

Explicitly address:

- Stable event identity across providers
- Source-to-destination event tracking
- Duplicate prevention
- Synchronization loop prevention
- Circular synchronization mappings
- Incremental synchronization
- Event creation, modification, and deletion
- Recurring events and recurrence exceptions
- Cancelled and rescheduled occurrences
- Time zones and daylight saving time
- All-day events
- Overlapping synchronization rules
- Destination-side manual modifications
- Provider-specific field limitations
- Concurrent synchronization jobs
- Partial synchronization failures
- Interrupted synchronization runs
- Retry strategies with exponential backoff
- Provider rate limits
- Expired or revoked credentials
- Application restarts
- Temporary provider outages

The synchronization engine must:

- Be idempotent.
- Persist synchronization state across restarts.
- Never create duplicate events during retries.
- Never modify or delete unrelated destination events.
- Avoid propagating generated events back through other synchronization rules unless explicitly configured.
- Avoid interpreting a failed or incomplete upstream response as event deletion.
- Recover safely from interrupted synchronization runs.

Evaluate how provider metadata, ICS UIDs, recurrence identifiers, and persistent database mappings can be used to establish reliable event identity.

Define explicit ownership semantics for synchronized events.

Provide safeguards against unintended mass creation, modification, or deletion of calendar events.

Where appropriate, support dry-run synchronization and reconciliation reports.

### 7. User Interface

Build a responsive, accessible, functional web interface.

Core views:

- Dashboard
- Connected calendar accounts
- Available calendars
- Synchronization rules
- Synchronization rule editor
- Event transformation settings
- Inclusion/exclusion rule editor
- Synchronization preview
- Synchronization history
- Connection health
- User settings
- Administration

The synchronization rule editor should make it immediately clear:

- Which calendars are sources.
- Which calendars are destinations.
- In which direction events are synchronized.
- Which event properties are copied or transformed.
- Which events are excluded.
- Whether any provider limitations apply.

Display meaningful errors with actionable recovery instructions instead of generic failure messages.

Use Fluent UI v9 consistently. Avoid introducing a separate custom design system unless genuinely necessary.

Prioritize usability, information density, accessibility, and consistency over decorative UI elements.

### 8. Observability

Provide per-account and per-rule synchronization health information.

Track:

- Last successful synchronization
- Last synchronization attempt
- Next scheduled synchronization
- Events created
- Events updated
- Events deleted
- Events skipped
- Synchronization duration
- Authentication failures
- Provider errors
- Retry attempts

Provide structured application logs and configurable log retention.

Avoid logging sensitive calendar content, credentials, OAuth tokens, or private ICS URLs by default.

## Technology Stack

Use the following technology stack:

### Runtime and Tooling

- Bun
- TypeScript with strict mode
- Bun package manager
- Bun test
- Bun format
- Bun lint, available since Bun 1.4.6 canary

Verify the availability and maturity of Bun's native formatting and linting capabilities against the installed version.

Avoid introducing redundant tooling when Bun provides a suitable native implementation.

### Backend

- ElysiaJS
- Bun-native APIs where appropriate
- End-to-end type safety between frontend and backend
- Runtime validation at external system boundaries

### Frontend

- React 19
- Fluent UI v9
- TanStack Router
- TanStack Query
- Other TanStack libraries where they provide demonstrable value
- Elysia Eden for type-safe API communication, if appropriate

Do not introduce libraries solely because they belong to the selected technology ecosystem.

### Persistence

Evaluate SQLite and PostgreSQL before selecting a database.

Consider:

- Self-hosted deployment simplicity
- Concurrent synchronization jobs
- Transactional guarantees
- Persistent job scheduling
- Database migrations
- Backup and restoration
- Data integrity
- Resource consumption

Prefer SQLite if it satisfies the application's actual requirements.

Avoid requiring Redis, message brokers, external job schedulers, or additional infrastructure unless justified by concrete technical requirements.

## Architecture and Engineering Principles

- Prefer a modular monolith.
- Prefer composition over inheritance.
- Keep provider-specific behavior isolated.
- Avoid god classes and oversized modules.
- Avoid unnecessary indirection and speculative abstractions.
- Avoid hardcoded provider assumptions.
- Avoid premature optimization.
- Avoid premature microservices.
- Minimize dependencies.
- Keep the implementation readable and maintainable.
- Prefer simple, explicit code over clever solutions.
- Less code is better when functionality, correctness, and readability are preserved.

Introduce abstractions only when they solve an existing problem or establish an essential provider boundary.

Keep the following concerns clearly separated:

- Application authentication
- Calendar provider authentication
- Calendar provider adapters
- Event normalization
- Synchronization planning
- Synchronization execution
- Event transformations
- Filtering
- Persistence
- Job scheduling
- API
- UI

Do not blindly apply enterprise architecture patterns.

## Security and Privacy

Calendar data may contain highly sensitive personal and corporate information.

Explicitly address:

- Encryption of stored credentials
- OAuth state and PKCE
- CSRF protection
- Secure session handling
- User and tenant isolation
- Server-side request forgery protection, particularly for user-supplied ICS URLs
- Authorization checks at API boundaries
- Secret management
- Credential rotation
- Data retention
- Account deletion
- Data minimization
- Backup security
- Prevention of sensitive data leakage between synchronization destinations

Avoid persisting complete event payloads unless required for synchronization correctness.

Ensure users understand which information leaves the source calendar and which destination accounts receive it.

## Deployment

The application must be suitable for resource-efficient self-hosting.

Support two first-class deployment methods.

### Native Linux

- Debian-based Linux environments
- Bare-metal installations
- Virtual machines
- Proxmox LXC containers
- systemd service
- Dedicated unprivileged service user
- Persistent application data directory
- Environment-based configuration

### Docker

- Production-ready Dockerfile
- Docker Compose
- Persistent volumes
- Health checks
- Non-root execution
- Graceful shutdown
- Configurable resource usage

Both deployment methods must support:

- External reverse proxies such as Caddy, Traefik, and Nginx
- Custom domains
- HTTPS
- Configurable public application URL
- OAuth callback configuration
- Database migrations
- Backup and restoration
- Straightforward upgrades

Do not require Kubernetes or external managed services.

## Testing

Prioritize automated testing of the synchronization engine and provider boundaries.

Include:

- Unit tests
- Provider adapter contract tests
- Integration tests
- Synchronization idempotency tests
- Recurrence and timezone tests
- Failure recovery tests
- Duplicate prevention tests
- Circular mapping tests
- Filtering and transformation tests
- Permission and user isolation tests
- End-to-end tests for critical user workflows

Use deterministic provider fixtures to test synchronization without requiring live provider credentials.

Ensure synchronization tests verify that unrelated destination events remain untouched.

## Implementation Process

Proceed in the following phases:

1. Technical feasibility analysis
2. Provider capability matrix
3. Requirements clarification
4. Architecture and technology decisions
5. Data model and synchronization semantics
6. Authentication and security design
7. UX/UI design
8. Implementation roadmap
9. Project scaffolding
10. Incremental implementation
11. Testing and hardening
12. Deployment documentation

Maintain project documentation covering:

- Requirements
- Architecture decisions and their rationale
- Provider limitations
- Data model
- Synchronization semantics
- Security considerations
- Deployment
- Known limitations

Challenge requirements that introduce unnecessary complexity or conflict with provider limitations.

Present concrete alternatives and their trade-offs rather than silently making significant architectural or product decisions.

Do not reimplement every keeper.sh feature without evaluating its usefulness.

## Initial Task

Start exclusively with Phase 1: Technical Feasibility Analysis.

Investigate keeper.sh and the official documentation of the relevant calendar providers.

In particular, determine:

1. What is possible with a privately controlled Google account?
2. What is possible with a corporate Microsoft 365 account without access to its Entra ID app registrations?
3. Can an externally registered multi-tenant OAuth application provide read/write access without employer involvement?
4. Which operations depend on corporate tenant consent policies?
5. Is there an officially supported alternative to a read-only ICS feed?
6. Which synchronization capabilities can realistically be guaranteed?
7. Which limitations must be reflected in the application's architecture and UI?
8. What would be a sensible MVP given these restrictions?

Present your findings, supporting documentation, trade-offs, and open questions.

Do not create project files or begin implementation until we have discussed the findings and agreed on the technical direction.
