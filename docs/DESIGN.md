# Storefront design

The open-book mark combines two leaves with a rising sun. The harbor illustration introduces the store. Newsreader headings, DM Sans text, dark green controls and a cream background carry through the catalog, book pages and checkout.

<table>
<tr>
<td width="50%"><a href="screenshots/storefront.jpg"><img src="screenshots/storefront.jpg" alt="Home page with lighthouse artwork and staff picks" width="100%"></a><br><strong>Storefront</strong> · Staff picks and discovery</td>
<td width="50%"><a href="screenshots/catalog.jpg"><img src="screenshots/catalog.jpg" alt="Catalog grid with genre and sorting controls" width="100%"></a><br><strong>Catalog</strong> · Filter and compare books</td>
</tr>
<tr>
<td width="50%"><a href="screenshots/detail.jpg"><img src="screenshots/detail.jpg" alt="Dune book details with price and stock" width="100%"></a><br><strong>Book details</strong> · Availability and reviews</td>
<td width="50%"><a href="screenshots/bag.jpg"><img src="screenshots/bag.jpg" alt="Bag with two selected titles and total in rupees" width="100%"></a><br><strong>Shopping bag</strong> · Quantities and subtotal</td>
</tr>
</table>

## Interaction decisions

- Search suggests books as the reader types. Arrow keys select a result, Enter follows it and Escape dismisses the menu.
- Filters use readable catalog paths. A reader can share a genre or sort order without sharing a session.
- Adding a book preserves the current view. The bag counter and status message confirm the change. The animated transition respects reduced motion.
- On narrow screens, search moves below the main navigation. The [phone screenshot](phone.jpg) shows the responsive website. Flutter uses its own screens and the same service.

## Reproduce the gallery

Run `node scripts/screenshots.js` with Chrome installed and port 3399 available. The script creates a temporary store, captures four 1280 by 880 views and removes its temporary store on exit. The illustration and cover designs are demonstration artwork.
