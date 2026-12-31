# Campus ordering and delivery

A student can have one active order, as buyer or deliverer. The deliverer pays the canteen and collects cash from the buyer. CampDeliver records their confirmations. It cannot independently verify that cash changed hands.

## Order rules

- An administrator sets the maximum quantity for each dish. The initial value is 20. For example, a canteen may allow 30 rotis and four burgers. An order can include up to eight different dishes from one canteen.
- A buyer starts with ₹500 for food. After three paid deliveries as a buyer, this rises to ₹600. After 15 it rises to ₹750. The delivery fee is extra. Cancelled and failed orders do not count. A complaint alone does not lower a limit.
- The administrator can pause a canteen or set daily opening and closing times in IST. Both times may be blank for manual availability. Overnight hours are supported. At closing time new orders and pickups stop. Already assigned orders can continue.
- Checkout checks the drop-off within the 1 km campus area and rechecks the live menu, fee, hours, quantity and buyer limit. A changed price needs review. Retries of one checkout use the same identifier and original details. The database enforces uniqueness per buyer. A changed payload cannot reuse a successful identifier. If the app closes during submission, check My Orders before starting a new checkout.

## Before spending money

1. The deliverer checks that the canteen can fulfil the request. If anything is unavailable, coordinate by chat or phone. The deliverer can cancel before spending money.
2. The buyer has 90 seconds from availability confirmation to approve. Missing approval expires the request. The server rejects a late approval. After approval, the buyer cannot cancel and the order cannot expire automatically.
3. The deliverer checks approval in the app before paying, records the purchase and makes the delivery. Only share the handover code when receiving the food. After verification, the buyer pays in cash and the deliverer confirms receipt.
4. For a problem after approval, use the order's issue form. An active issue cannot be overwritten by a second report. Student support can collect further details. Administrators can record a resolution or close a failed order. Marking an order paid requires verified handover.

## Fair use and session settings

| Activity                             | Limit                                                                                                                       |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Orders placed and quests accepted    | Five of each in 10 minutes                                                                                                  |
| Buyer cancellations after acceptance | Three in 24 hours pause checkout for six hours from the last cancellation. System and deliverer cancellations are excluded. |
| Incorrect handover codes             | Five failures pause verification for 15 minutes                                                                             |
| Order chat and student support chat  | 15 per 30 seconds and 10 per minute respectively                                                                            |
| Reports and feedback                 | Five reports and three feedback submissions in 24 hours                                                                     |
| Sign-in and registration             | 12 app sign-in attempts per five minutes and one signup code request per minute per email                                   |

Registration uses college email verification. Phone numbers are for contact and sign-in. No paid SMS verification is involved. Settings shows session labels, recent refresh times and the current session when identifiable. Multiple sessions may belong to one device. Signing out other sessions stops renewal. Existing access can take time to expire.

## Release and verification

Apply [migration 0011](../packages/db/migrations/0011_campus_rules.sql) after 0010, before deploying the API. Release compatible Expo and Next.js clients together with the API. The server needs access to the authentication session records. Existing orders retain their original purchase flow. Older clients cannot place a new order or accept a quest that requires approval.

Check a duplicate checkout, a changed price, an overnight closure, a rejected late approval and an approved purchase with two student accounts. Check that the buyer can cancel before approval, that the deliverer can cancel for unavailable food before paying, and that neither party can cancel after purchase. Verify the current session and sign-out on two devices. Use test data for these checks.
