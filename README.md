# Cloth Shop POS and Inventory

A local billing and inventory web application for a clothing store. It includes:

- Barcode scanning checkout for T-shirts, pants, jeans, joggers, shirts, shoes, sportswear and any products you add.
- Stock management with low-stock alerts.
- Registered customers and automatic loyalty discounts.
- Extra bill-value discount for customers buying more in one visit.
- GST bill calculation, printable invoice and sales dashboard.
- WhatsApp bill sharing to the customer's registered mobile number.
- UPI intent and amount-specific QR payment screen.

## Run It

Install [Node.js 18 or newer](https://nodejs.org/) if it is not already installed.

```powershell
cd "C:\Users\DELL\Documents\Codex\2026-05-25\i-want-to-open-a-cloth"
npm start
```

Open [http://localhost:3000](http://localhost:3000).

No `npm install` is required; this project only uses built-in Node.js modules.

## First Setup

1. Open **Settings** and replace the shop name, address, phone and `yourshop@upi` with your real UPI ID.
2. Set the GST percentage appropriate for your products and business registration.
3. In **Inventory**, edit the demo products or enter new products and their barcode numbers.
4. Register customers with the number on which they want WhatsApp bills.

The data is stored in [data/store.json](./data/store.json). Keep regular backups of this file.

## Billing Workflow

1. On **Billing**, scan a product barcode with a USB barcode scanner. Most scanners work as keyboards and submit with Enter. You can also click products.
2. Choose a registered customer to apply loyalty discount and enable WhatsApp bill sending.
3. Select **Cash**, **Card**, or **UPI / QR**.
4. For UPI, the cashier shows the QR code and confirms **Payment Received** only after seeing payment confirmation in the shop's UPI/bank app.
5. Print the bill or select **Send WhatsApp Bill**, which opens WhatsApp Web/app with the invoice message prepared for the registered number.

Demo barcodes include `TS001`, `JN001`, `PT001`, `JG001`, `SH001`, `SW001` and `SO001`. A demo Gold customer is registered as `9876543210`.

## Discounts Included

| Rule | Discount |
| --- | ---: |
| Previous spend at least Rs 5,000 | 3% Silver loyalty |
| Previous spend at least Rs 15,000 | 5% Gold loyalty |
| Previous spend at least Rs 30,000 | 8% Platinum loyalty |
| Current bill at least Rs 5,000 | Additional 2% |
| Current bill at least Rs 10,000 | Additional 4% |

## UPI and WhatsApp Notes

The QR screen creates a standard UPI payment intent with the bill amount and your UPI ID. The QR image uses an online QR image service, so internet access is required to display it. This starter system records a UPI payment when the cashier confirms it.

For fully automatic payment verification, refunds, settlement reporting and secure production use, integrate an authorized Indian payment gateway such as Razorpay, Cashfree or PhonePe using business credentials and server-side webhooks.

WhatsApp sharing opens the normal WhatsApp send screen. Automatic unattended message sending requires the WhatsApp Business Platform and an approved message template.

## Test

```powershell
npm test
```

## Before Production Use

This is a practical local starter app, not an audited accounting or compliance product. Before using it as a multi-user production POS, add staff login/PIN permissions, database backups, invoice/GST configuration reviewed by your accountant, HTTPS, and a payment gateway webhook for confirmed online payments.
