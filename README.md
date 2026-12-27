# HitKeep for EmDash

This native EmDash plugin loads [HitKeep’s tracker](https://hitkeep.com/guides/tracking/tracker-architecture/) through `EmDashHead` after an administrator enables it. EmDash stores the settings. HitKeep handles collection and reports.

Source is available at [HitKeep/hitkeep-emdash](https://github.com/HitKeep/hitkeep-emdash). `@hitkeep/emdash` is the local manifest name; the npm package remains private and unpublished, and npm scope ownership and availability have not been verified. It is **not** an EmDash sandboxed registry plugin: executable page fragments require trusted native installation.

## Compatibility

The plugin pins EmDash **1.8.0**. Both local fixtures use Astro **7.5.2**, `@astrojs/react` **7.1.10**, React **19.3.1** and Node **24.22.3**.

| Host | Adapter | Verified locally |
| --- | --- | --- |
| Node | `@astrojs/node` 11.2.1 | SQLite, settings, page rendering, cache invalidation and removal |
| Cloudflare | `@astrojs/cloudflare` 14.4.11 | Local workerd, D1, settings, page rendering and removal |

Use full-document navigation with HitKeep 2.22.1. With Astro ClientRouter, a state update on the same URL after a long dwell can send another pageview for the previous route. Keep the two-view browser assertion enabled when qualifying a replacement tracker. Hosted Cloudflare deployments remain unverified.

For that Cloudflare build, preserve server module execution order in the host's existing Astro configuration:

```js
vite: {
  environments: {
    ssr: {
      build: {
        rolldownOptions: {
          output: {strictExecutionOrder: true}
        }
      }
    }
  }
}
```

[Strict execution order](https://rolldown.rs/reference/OutputOptions.strictExecutionOrder) keeps Kysely’s server modules in initialization order. Earlier builds without it could return HTTP 500 before the plugin ran. Keep the setting under `ssr` to leave browser bundles unchanged.

## Get started

Clone the source and build a local artifact (no npm registry installation is available):

```sh
git clone https://github.com/HitKeep/hitkeep-emdash.git
cd hitkeep-emdash
npm ci
npm test
npm pack
npm install /path/to/hitkeep-emdash-0.1.0.tgz
```

Run the last command in your EmDash host, then register the native descriptor:

```js
import {hitkeepPlugin} from '@hitkeep/emdash';
// Inside your existing emdash({...}) configuration:
plugins: [hitkeepPlugin()]
```

Keep the host's existing Astro adapter, React integration and EmDash configuration. Register this descriptor once under `plugins`, rather than `sandboxed`.

The public layout must provide the native head seam:

```astro
---
import {createPublicPageContext} from 'emdash/page';
import {EmDashHead} from 'emdash/ui';
const page = createPublicPageContext({Astro, kind:'custom', title:'Page title'});
---
<head><EmDashHead page={page} /></head>
```

Use the theme's existing page context when available. A missing `EmDashHead` silently omits the tracker. Inspect the rendered public page source for exactly one asynchronous `hk.js` script after installation.

In **Plugins → HitKeep → Settings**, enter the public HitKeep base URL and enable collection. The generated settings backend requires `plugins:manage` for reading and changing values. Both form and runtime default to `enabled=false` and `baseUrl=""`.

The URL must be absolute HTTPS, without credentials, whitespace, controls, markup, query parameters or a fragment. An optional deployment prefix accepts ASCII letters, numbers, `/`, `.`, `_`, `~` and `-`, with no `.` or `..` path segments or percent encoding. Examples:

- `https://analytics.example.com` → `https://analytics.example.com/hk.js`
- `https://analytics.example.com/analytics/` → `https://analytics.example.com/analytics/hk.js`
- A verified custom tracking host works the same way.

If you copied the tracker URL, remove the final `/hk.js` and any query string. EmDash may save a URL that the plugin rejects when rendering. An invalid URL leaves the page usable and loads no tracker. The server never fetches the configured URL. Verify the spelling and ownership of the host before enabling it. Its scripts will run on your public pages.

Remove any manual tracker snippet or tag-manager installation before enabling the plugin. The stable fragment key deduplicates native contributions within one head placement; it cannot discover a separately written theme or tag-manager script. Render `EmDashHead` once per document.

## Privacy, previews and policy

The adapter adds only `src` and `async`. It supplies no site ID, DNT override, localhost override, Web Vitals option or persistent identifier. HitKeep's existing tracker owns cookieless collection, DNT, visitor opt-out, automatic events and client navigation. Cookieless does not mean a consent policy is automatically satisfied.

Admin paths containing an `_emdash` segment, URLs carrying `_preview` or `_edit` (including empty flags), and EmDash request contexts with verified `preview` or `editMode` produce no fragment. This does **not** exclude every signed-in staff member browsing an ordinary public page: the fragment API does not provide a general authenticated-user context. Theme-level staff suppression must also account for shared route caches.

The plugin does not change CSP. Permit the chosen tracker origin in your host's `script-src` and its collection endpoints in `connect-src` only if your policy permits collection. Restrictive policies continue to block it. This candidate does not claim nonce or `strict-dynamic` support.

When consent must precede **any** tracker request, leave automatic injection disabled everywhere. Your CMP must own loading, navigation and revocation. Removing a loaded script does not remove its listeners or timers; revocation needs the tracker's supported opt-out behavior and a fresh document as appropriate to your policy. No general CMP integration is included or claimed.

## Disable, update and remove

1. Disable **Enable HitKeep** before changing or removing an installation.
2. Invalidate every cached public HTML response at the route cache, CDN, proxy and static output layers you use. A warm cache can keep serving the old script without executing the fragment hook. Object-cache invalidation alone is insufficient.
3. For Astro's cache, invalidate the affected routes using the supported host cache API (`Astro.cache.invalidate({path:'/affected-route'})`). Purge all affected language routes too. For prerendered pages, rebuild and redeploy the host. Use your CDN/provider's existing purge operation separately.
4. Reload a public page and check that its source has no `hk.js` script and the browser makes no tracker requests. Already open documents may keep the old tracker running until navigation/reload.

For a local update, retain the prior tarball and lockfile, install the replacement artifact in the host, rebuild/restart, invalidate cached HTML, and repeat the public/preview checks. This first candidate has no released predecessor, so no cross-release upgrade is claimed. The test runner verifies packed reinstallation. Roll back by reinstalling the saved artifact and host lockfile, rebuilding and purging caches.

To remove completely, remove the descriptor import and its `plugins` entry, run `npm uninstall @hitkeep/emdash` in the host, rebuild/restart, and purge cached HTML. Host-managed plugin settings may remain in EmDash's database; no custom tables or deletion hooks are added.

## Reproduce checks

```sh
npm ci
npm test
npm run test:hosts -- node
npm run test:hosts -- cloudflare
```

After changing a packaged file, rebuild the tarball and refresh its integrity in both fixture locks. Review the lockfile diffs before committing. Each host installs the locked candidate with `npm ci`.

```sh
npm pack
for host in node cloudflare; do
  (cd "fixtures/$host" && npm install --package-lock-only --ignore-scripts ../../hitkeep-emdash-0.1.0.tgz)
done
```

The host runner packs the artifact, installs it into the selected fixture, builds and starts it locally, then exercises real EmDash settings handlers, SQLite/D1 runtime, theme insertion, disabled/default/invalid values, permissions, language routes and preview/edit URLs. Both hosts test descriptor removal. The Node fixture also verifies cached HTML before and after a purge. The Cloudflare fixture has no HTML route cache.

Fixtures have synthetic-identity settings and cache-purge routes for local tests. **Never deploy these fixtures.** They are excluded from the npm artifact. Role tests exercise EmDash's real authorization handler with synthetic identities; they do not replace real passkey/session acceptance.

Push and pull-request checks exercise both packaged hosts and the Blob/string beacon fixture. Manual CI additionally accepts a public HitKeep commit and the SHA-256 of the compiled tracker. It uses the URL from each rendered host and simulates a hidden page and a delayed same-URL history update before navigation. The package excludes the tracker.

Set `tracker_commit` to the full public HitKeep commit and `tracker_sha256` to the digest of the reviewed tracker build. To repeat the check locally, run these commands.

```sh
bash tests/build-tracker.sh /path/to/hitkeep "$tracker_commit" "$tracker_sha256"
HITKEEP_TRACKER=artifacts/hk.js npm run test:hosts -- node
HITKEEP_TRACKER=artifacts/hk.js npm run test:hosts -- cloudflare
```

For real browser checks, append `--serve` to a host command and use its printed loopback URL. In `ego-browser nodejs`, import `checkBrowser` from the absolute path to `tests/browser.mjs`. Pass a page from your task space, the URL, and absolute paths for the tracker and report.

```js
await checkBrowser({page, base, trackerPath, reportPath, clientNavigation: false});
```

The driver fulfills `hk.js` locally, blocks collection to `.invalid` and records synthetic beacon sends. It requires one pageview each for `/` and `/de/second`, and checks hidden-page visibility samples separately by page ID. It also checks DNT, opt-out, blocked scripts, offline rendering and a consent route without automatic requests. Repeat with `clientNavigation: true` to detect duplicate views on Astro navigation. Press Enter in the host terminal to finish the removal checks. A real CMP grant and revocation lifecycle still requires deployment testing.

## Contributing

We welcome [AI-assisted contributions](https://github.com/HitKeep/.github/blob/main/CONTRIBUTING.md). Run the [checks for your host](#reproduce-checks), name the host and EmDash version, and show that public pages load the tracker only once.

## References

- [Native authoring](https://docs.emdashcms.com/plugins/creating-native-plugins/your-first-native-plugin/)
- [Generated settings](https://docs.emdashcms.com/plugins/creating-native-plugins/react-admin/)
- [Page fragments and deduplication](https://docs.emdashcms.com/plugins/creating-native-plugins/page-fragments/)
- [Route caching](https://docs.emdashcms.com/deployment/route-caching/)
- [Cloudflare host configuration](https://docs.emdashcms.com/deployment/cloudflare/)
- [HitKeep tracker behavior](https://hitkeep.com/guides/tracking/tracker-architecture/)
- [Official hosted tracker URL](https://hitkeep.com/guides/integrations/wordpress/)

A maintainer still needs to apply this installation, privacy, theme-seam and removal guidance to the dedicated public EmDash integration guide. GitHub source availability does not imply npm publication, a registry listing, a stable release or full production acceptance.
