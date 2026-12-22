# Search and indexing

The configured metadata origin is `https://leafquay.ahmershah.dev`. Leafquay runs on loopback for this release. No public deployment or search ranking is implied.

| Page or resource | Behavior |
| --- | --- |
| Home, active books and reader guides | Server-rendered title, description, canonical link, Open Graph title and image |
| Catalog | Genre and page paths can be indexed. Search results and custom sorting use `noindex`. |
| Accounts, checkout, staff and error pages | Excluded from indexing through page metadata |
| `/sitemap.xml` | Home, catalog, guide pages and current active book slugs |
| `/robots.txt` | Points to the sitemap and discourages crawling API and staff paths |
| `/llms.txt` and `/llms-full.txt` | Reader guide links and a server-generated listing with price, description and availability |

## Structured data

Indexable pages include a JSON-LD graph with a WebSite entity. Non-home indexable pages add a BreadcrumbList. A book detail page includes Product and Offer data for the displayed title, PKR price and stock state. The server escapes less-than characters before embedding JSON in HTML.

## Verification

Start the store and inspect the source for `/books/dune`. Compare the canonical URL, offer and breadcrumbs with the visible page. Then inspect `/books/search/dune` for the robots directive. The inventory test archives a title and checks both sitemap removal and a missing book response. Public metadata files revalidate on subsequent requests. Robots instructions are advisory. The server enforces access control independently.
