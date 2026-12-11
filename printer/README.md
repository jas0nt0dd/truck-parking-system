# Truck Parking receipt printing

## Standalone desktop printer test

Open `test-receipt.html` in a browser and click **Print test receipt**. Choose
the **PSF-307** printer and its 80 mm paper setting. The sample is not a real
parking session or payment.

## Print from Truck Parking

On the gatekeeper's **Truck Exit** screen, select a truck and complete its exit
with **Collect Payment & Exit** or **Exit as Pending**. The success screen shows
the session's actual parking and payment details.

### Android direct USB

Connect the printer's USB cable to the Android phone using a USB OTG/host
adapter. Keep the printer powered by its own power supply. Open the hosted app
in Chrome over HTTPS, complete a test exit, and tap **Print Receipt**. The first
print may prompt you to select and authorize the USB printer; later prints use
the authorized device.

The app sends ESC/POS receipt bytes directly to a USB bulk-output interface.
This requires Android USB host/OTG support and a Chrome browser that exposes
WebUSB. Bluetooth printing is not used by this path. If USB printing is
unavailable, try the hosted site in Chrome and check the OTG adapter, Android
USB permission prompt, and printer USB mode.

On desktop, **Print Receipt** continues to use the browser's print dialog and
the installed printer driver.
