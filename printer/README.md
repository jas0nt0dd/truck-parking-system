# Truck Parking receipt printing

## Standalone printer test

Open `test-receipt.html` in a browser and click **Print test receipt**. Choose
the **PSF-307** printer and its 80 mm paper setting. The sample is not a real
parking session or payment.

## Print from Truck Parking

On the gatekeeper's **Truck Exit** screen, select a truck and complete its exit
with **Collect Payment & Exit** or **Exit as Pending**. The success screen shows
the session's actual parking and payment details. Click **Print Receipt**, then
select **PSF-307** in the browser's print dialog.

Printing happens on the gatekeeper's computer through the installed Windows
printer driver. It does not send print jobs from the backend server.

## Test from Android

Pair the printer with the Android device and install/enable the Android printer
service or app recommended by the printer vendor. In Truck Parking, complete a
test exit and tap **Print Receipt**; Android should show its print dialog, where
you can select the printer service and Bluetooth printer.

The web app uses the Android system print dialog; it does not open an arbitrary
Bluetooth app or send raw Bluetooth commands. If the printer service does not
appear in Android's print dialog, ask the vendor which Android print service is
compatible or whether their app provides a supported share/print integration.
