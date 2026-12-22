# Leafquay web store

This package contains the storefront, Express service, catalog, local artwork and SQLite schema. The [repository](https://github.com/ahmershahdev/leafquay) also contains the Flutter client, coverage tools and academic documentation.

## Run the packaged store

Use Node.js 22.19 or later. Download the web archive from the [private release](https://github.com/ahmershahdev/leafquay/releases). Alternatively, authenticated GitHub Packages users with repository access and package read permission can retrieve it with `npm pack @ahmershahdev/leafquay@1.0.0 --registry=https://npm.pkg.github.com`.

Extract the archive to a new directory. In the extracted `package` folder run `npm ci --omit=dev` followed by `npm start`. Open http://127.0.0.1:3000. The server creates a new database under `.local/store`. Use fictional addresses. Read the verification code in the local mailbox shown by the sign-in form. Checkout simulates cash on delivery.

Keep your database, mailbox, credentials and private configuration outside any archive you share. To upgrade, stop the server and back up the entire data directory first. Set `DATA_DIR` to the retained directory before restarting the new version.
