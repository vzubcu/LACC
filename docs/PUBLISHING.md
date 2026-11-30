# Publishing the documentation website and social preview

The static documentation landing page lives at [index.html](index.html).
It uses local CSS and SVG assets; there is no npm build or JavaScript required.
Its guide links open the canonical Markdown documents on GitHub.

## GitHub Pages

A maintainer can preview `docs/index.html` locally in a browser. For public
hosting, enable GitHub Pages in [repository settings](https://github.com/vzubcu/LACC/settings/pages)
using **Deploy from a branch → main → /docs**. This is a separate repository
setting; committing the static files does not publish the site. Only enable
hosting if its build/deployment policy is acceptable. No custom workflow or
hosted test job is added by this change. Verify the published URL before adding
it to the public README or repository homepage.

## Social preview

The vector source is [assets/social-preview.svg](assets/social-preview.svg)
(1280 × 640). Export to PNG with a trusted SVG renderer; upload the PNG in
[repository settings](https://github.com/vzubcu/LACC/settings), Social preview.
This is a repository setting, not an automatic consequence of a Git commit.
The design intentionally contains no fabricated usage percentages, stars or
certifications.
