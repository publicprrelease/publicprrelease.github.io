# Editing the site without a developer

The site is edited through a free, git-based editor. You log in with GitHub, open a release, change it and save. The save becomes a commit in this repository, and the "Build and Deploy to GitHub Pages" workflow rebuilds the site from it, usually within a minute.

There is no database, no file bucket and no card on file. Everything the site publishes is a file in this repository:

| What | Where |
| --- | --- |
| One release per file | `content/releases/<slug>.json` |
| One promotion per file | `content/promotions/<name>.json` |
| Images | `src/assets/img/releases/`, served from `/assets/img/releases/` |
| Field definitions for the editor | `.pages.yml` |
| Site settings (name, desk email, address) | `config.js` |

## One-time setup

1. Open <https://app.pagescms.org/> and sign in with the GitHub account that owns `publicprrelease/publicprrelease.github.io`.
2. When GitHub asks, install the Pages CMS app on the `publicprrelease` account. Choose "Only select repositories" and pick `publicprrelease.github.io`.
3. In Pages CMS, search for `publicprrelease.github.io` and open it.
4. Open **Releases** and check that the existing releases load. If they do, setup is finished.

Nothing else needs creating. There is no project to provision and no billing step.

## Everyday use

- **Edit a release:** open **Releases**, pick one from the list, change the fields, then **Save**. The commit message is filled in for you.
- **Add a release:** **Releases → New**. The title becomes the file name; set the `slug` yourself (lowercase, dashes) because that is the URL: `/releases/<slug>/`.
- **Draft a release:** set `status` to `pending`. It stays in the repository but is not published. Set it back to `approved` to publish.
- **Feature a release:** tick `is_featured` to put it in the homepage block.
- **Images:** upload in the `image_url` field. The file is committed under `src/assets/img/releases/` and the field stores `/assets/img/releases/<file>`. There is no separate media library to manage.
- **Promotions:** the sidebar, in-article and footer cards are under **Promotions**.

## What the build checks

A release needs a title, a slug, a summary, a body and a category. If one is missing, or the slug has capitals or spaces, the build stops and the Actions log names the file. Nothing half-published goes live: the previous version of the site stays up.

## If the editor is ever unavailable

Every release is a plain JSON file in `content/releases/`. Editing that file directly on GitHub (pencil icon → commit) has exactly the same effect as saving in the editor.

## Cost

Pages CMS's hosted editor is free for a public repository, the GitHub Actions build runs on the free allowance for public repositories, and GitHub Pages hosting is free. No payment method is required anywhere in this path.
