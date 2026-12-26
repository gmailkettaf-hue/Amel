# Firebase Authentication configuration

Firebase Authentication is enabled for project `amal-production-518812`.

## Cloudflare Pages build variables

Add the following **build-time** variable to every Pages project that builds an Amal frontend using `@amal/ui`:

- `VITE_FIREBASE_API_KEY`: the Web API key from Firebase Project settings → General → Your apps → Amal Core.

Apply it to `amal-core`, `amal-customer`, `amal-artisan`, `amal-reels`, `amal-admin`, and `amal-advertising` where those apps use the shared email/password component. Trigger a new Pages build after saving the variable.

The Web API key is a public Firebase client configuration value; never place a service-account private key in a Vite variable.

## Backend

The Worker must run database migrations through `0037_firebase_auth.sql` before enabling the new endpoint. The endpoint verifies Firebase ID-token signatures against Google's Secure Token JWK set, validates the project audience/issuer and verified email claim, maps the Firebase UID to the existing D1 user, and issues an Amal session. New public registrations receive only the `customer` role. Other roles remain controlled by existing trusted admin workflows.

No production Worker deployment or D1 migration is performed by this change. Configure the variable and deploy the migration/Worker only after the pull request and CI are reviewed.
