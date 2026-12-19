# Application overview

Listify is an application for managing shopping lists, products, units of measure, and categories. Below is a short overview of the application's main views, with screenshots.

## Shopping lists

The main view of the application — lets you create, edit, mark as complete, and delete shopping lists.

![Shopping lists](screenshots/shopping-lists.png)

### Shopping list detail

Opening a specific list shows its products grouped by category. Users can check off purchased items and track the list's completion progress.

![Shopping list detail](screenshots/shopping-list-detail.png)

### Sharing a shopping list

The owner of a list can share it with other accounts through an invite link, available in the list's Share dialog (copy the link, send it, or generate a new one). Anyone who is signed in and opens the link joins the list.

- Members can add, edit, remove, and check off items, and change the list's status (complete or restore it). They cannot rename or delete the list, and they can leave it at any time.
- The owner sees the list's members and can remove them, optionally invalidating the link at the same time. Generating a new link makes the old one stop working; existing members keep their access.
- In the overview, shared lists are marked "Shared by …" (for members) or "Shared · N other members" (for the owner).
- File export and import are unchanged (the export button is now labelled "Export").
- In the Share dialog the owner sets each member's access for that list only: "Can edit" or "View only". View-only members see the list (marked "View only" in the overview) but cannot add, edit, remove, or check off items, or complete or restore the list.

### Linked people

On the "Linked people" screen you link another Listify account once, by its exact name or e-mail, and choose its default access (edit or view only). The person then sees an invitation (on their "Linked people" screen and as a notice above their shopping lists) and accepts or declines it; until then the link is shown as "Waiting for acceptance". Every list you create or import after they accept is shared with them automatically, with that access; lists created earlier are not affected. They can later stop getting your new lists; lists already shared stay until they leave them. A name or e-mail with no matching account shows "not found" and creates no link; if several accounts share a name, use the e-mail. Removing a link takes the person off the lists that were shared with them automatically and stops sharing new ones. Accounts become findable after they sign in to Listify once.

## Products

Manage the product dictionary, each product with an assigned unit of measure and category.

![Products](screenshots/products.png)

## Units of measure

Manage the units of measure used by products (e.g. kilogram, piece). One unit can be marked as the default.

![Units of measure](screenshots/units.png)

## Categories

Manage the categories that products can be assigned to.

![Categories](screenshots/categories.png)
