# The Watchtower review check

Every PR on `rock` gets a **Watchtower review** status. On most it passes at once. A PR that changes a protected file
passes only when Watchtower's last review covers the change and asks for no fixes.

`scripts/review-check.mjs` decides and `.github/workflows/review-check.yml` runs it, from `rock`'s own copy, so a PR
cannot change the check that judges it. The character App posts the status.

## Protected files

`PROTECTED` in the script is the list: the Workers' source and migrations, the payment files, `.github/`, the Wrangler,
header and package files, the scripts that workflows run with a write token or deploy secret, and any change to the
page's content policy in `src/index.html`. Generated data is left out (`GENERATED`, and the coordinates and
fingerprints in `worker/src/rescue-routes.js`).

## What it says

| Status | When |
|---|---|
| Passes | No protected file, a clean review of this change, an expired wait, or an admin's override |
| Waits | A draft, or a ready PR whose change has no review yet |
| Fails | Watchtower asked for fixes, warned of malicious code, or gave a verdict the check cannot read |

- **It reads reviews from Watchtower's account only**, whoever wrote the PR, that account's owner included.
- **Merging `rock` in keeps the review**, as long as the PR's own changes come out the same.
- **The merge queue's commit is decided again**, so a review that asks for fixes after the PR was queued stops it.

## When the reviewer is offline

Watchtower runs on one laptop. A ready PR that has waited `EXPIRES_HOURS` with no review of its change stops needing
one, and the status says it expired. Each push starts the wait again, and time as a draft does not count. The wait is
timed by the App's own statuses, not by commit dates.

It is the wait that is measured, not the laptop: a reviewer that is paused or out of usage counts as offline too.

Fixes already asked for never expire on the change they were asked of, and a malicious code warning never expires. A
review that arrives before the merge counts again.

GitHub runs few of a workflow's scheduled events, so an expiry can show up late: every PR push, review and queued merge
looks for one too. To look now, anyone with write access can run the workflow by hand:

```sh
gh workflow run review-check.yml
```

## Letting a PR through

An admin can override the check for a PR's current commit. The App posts who did it and why on the PR, and a later push
needs its own.

```sh
gh workflow run review-check.yml -f pr=1234 -f reason="Sign-in is down; this restores it"
```

## Making it required

The status is only information until `rock`'s branch protection requires it. To require it, add **Watchtower review** to
the required checks, bound to the character App, once open PRs carry the status. `pages.yml` already posts it on the
generated commits it pushes to `rock`. To stop requiring it, take it off that list.

It stops accidents, not a maintainer set on getting round it: an admin can change the rule, and anyone who can push a
workflow to the repository could misuse the App's key.
