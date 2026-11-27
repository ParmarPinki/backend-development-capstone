# Capstone Project Submission

**Module 4 Capstone Project — Backend Development**

**Storefront project name** [Enter the Module 3 storefront name]

Copy this content into the [official AlmaBetter template](https://docs.google.com/document/d/1DefwKLDtmKo1T7XavzuDJayvD7al37h-/edit) in your Google Drive.

## Team Member Name Email and Contribution

[Leave this field blank for an individual submission. For a team submission, enter each member’s name, email, and contribution.]

## GitHub Repository

[Insert the public GitHub repository URL.]

## Deployment

[Insert the live Render web application URL.]

## Video Demonstration

[Insert the publicly accessible YouTube or Loom URL. The recording must run for at least 15 minutes.]

## Capstone Project Summary

This project provides the backend for an e-commerce storefront. Shoppers need a shared product catalog and a way to save items while browsing. A storefront that keeps everything in the browser cannot enforce shared product data or server-side rules. The backend stores the catalog, each guest’s cart, and each guest’s favorites in MongoDB so that their selections are available when they reload the storefront.

The application uses Node.js, Express, Mongoose, and MongoDB. Its HTTP application configures routes and middleware in app.js. A separate index.js connects to the database, initializes indexes, and starts the server. The catalog endpoints return all products or filter them by category. The cart endpoints add, read, update, and remove items. The favorites endpoints add, read, and remove saved products. The browser demo calls these APIs and shows a confirmation after a successful write. Swagger UI documents the requests and lets reviewers try them directly.

Guest list operations require a signed session token. The server validates identifiers and quantities before querying MongoDB. Cart calculations use the stored product price in integer paise. A unique index on guest and product, paired with an atomic upsert, prevents duplicate entries when an add is retried. Request IDs connect API errors with structured log entries for troubleshooting.

The project demonstrates how a database-backed API can keep a catalog and shopping selections consistent across page reloads. Automated integration tests exercise catalog filters, cart changes, favorites, concurrent additions, guest isolation, and invalid inputs against MongoDB. The next improvements would be catalog pagination for larger datasets and authenticated accounts for shoppers who want saved lists across devices.

## Before submitting

Set the Google Doc to **Anyone with the link → Viewer**. Verify all three links from a signed-out browser before submitting the Google Doc link on the AlmaBetter dashboard.
