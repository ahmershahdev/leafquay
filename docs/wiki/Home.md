<p align="center"><img src="../../public/mark.svg" alt="Leafquay open book and leaf emblem" width="88"></p>
<h1 align="center">Leafquay</h1>
<p align="center"><strong>An independent bookstore for web and mobile</strong></p>

<p align="center"><a href="https://github.com/ahmershahdev/leafquay">Source</a> · <a href="https://github.com/ahmershahdev/leafquay/releases">Releases</a> · <a href="https://github.com/ahmershahdev/leafquay/issues">Issues</a></p>

Leafquay connects a web bookstore and Flutter client to the same catalog, reader accounts and order history. Start with 64 titles in 15 genres. Prices are illustrative Pakistani rupee amounts. Cash on delivery is simulated.

<table>
<tr>
<td width="50%"><a href="../screenshots/storefront.jpg"><img src="../screenshots/storefront.jpg" alt="Home page with lighthouse artwork and staff picks" width="100%"></a><br><strong>Storefront</strong> · Staff picks and discovery</td>
<td width="50%"><a href="../screenshots/catalog.jpg"><img src="../screenshots/catalog.jpg" alt="Catalog grid with genre and sorting controls" width="100%"></a><br><strong>Catalog</strong> · Filter and compare books</td>
</tr>
<tr>
<td width="50%"><a href="../screenshots/detail.jpg"><img src="../screenshots/detail.jpg" alt="Dune book details with price and stock" width="100%"></a><br><strong>Book details</strong> · Availability and reviews</td>
<td width="50%"><a href="../screenshots/bag.jpg"><img src="../screenshots/bag.jpg" alt="Bag with two selected titles and total in rupees" width="100%"></a><br><strong>Shopping bag</strong> · Quantities and subtotal</td>
</tr>
</table>

## Portfolio and walkthrough

These portfolio pages are prepared locally. The links will become available when the portfolio is published.

| Resource | What it covers |
| --- | --- |
| [Leafquay project page](https://ahmershah.dev/projects/leafquay) | Screenshots, architecture and local verification results |
| [Narrated walkthrough](https://ahmershah.dev/projects/leafquay/walkthrough-720.mp4) · 2 min 10 sec | Follow two copies of Dune from search to the receipt and updated stock. [English captions](https://ahmershah.dev/projects/leafquay/walkthrough.vtt) |
| [When Two Readers Buy the Last Book in Leafquay](https://ahmershah.dev/blogs/leafquay-when-two-readers-buy-the-last-book) · 7 min | How stock checks, request keys and transactions handle competing purchases |
| [Leafquay case study](https://ahmershah.dev/blogs/leafquay-case-study-designing-a-bookstore-that-recovers) · 7 min | What broke during checkout and testing, what changed and what still needs a device test |

## First order

Install Node.js 22.19 or later. From the repository root run `npm ci` and `npm start`. Open http://127.0.0.1:3000. Add two copies of *Dune*, enter a synthetic email and solve the local challenge. Read the code in the indicated mailbox under `.local/store`. Apply READ10 to reduce Rs. 4,380 to Rs. 3,942.

## Explore the system

| Task | Guide |
| --- | --- |
| Set up the local store or Flutter client | [[Runtime]] · [[Mobile]] |
| Understand data flow, ERD and checkout | [[Architecture]] |
| Explore the storefront | [[Design]] · [[SEO]] |
| Review roles and verification | [[Security]] |
| Reproduce the test runs | [[Quality]] |
| Download or assess the project | [[Package]] · [[Submission]] · [[Roadmap]] |
