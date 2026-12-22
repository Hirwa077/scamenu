-- Starting subscription plans. Edit them later from the platform admin "Plans" page.
INSERT INTO plans (id, name, description, price_monthly, currency, features, max_branches, sort_order)
SELECT UUID(), 'Starter', 'For a single cafe, bar or small restaurant getting started with QR menus.', 15000, 'RWF',
  JSON_ARRAY('Digital QR menu','QR codes for every table','Order management','Basic reports'), 1, 1
WHERE NOT EXISTS (SELECT 1 FROM plans);

INSERT INTO plans (id, name, description, price_monthly, currency, features, max_branches, sort_order)
SELECT UUID(), 'Professional', 'For busy restaurants and hotels that need their whole team on board.', 35000, 'RWF',
  JSON_ARRAY('Everything in Starter','Hotel room service by QR','Team accounts and roles','Reservations','Customer feedback','Detailed reports'), 3, 2
WHERE NOT EXISTS (SELECT 1 FROM plans WHERE name = 'Professional');

INSERT INTO plans (id, name, description, price_monthly, currency, features, max_branches, sort_order)
SELECT UUID(), 'Enterprise', 'For groups running several locations under one account.', 75000, 'RWF',
  JSON_ARRAY('Everything in Professional','Up to 20 branches','Branch-by-branch reporting','Priority support'), 20, 3
WHERE NOT EXISTS (SELECT 1 FROM plans WHERE name = 'Enterprise');
