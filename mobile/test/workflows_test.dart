import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:leafquay/main.dart';
import 'package:leafquay/store.dart';

final book = <String, dynamic>{
  'id': 1,
  'title': 'Dune',
  'genre': 'Science fiction',
  'author': 'Frank Herbert',
  'description': 'A story of Arrakis',
  'cover': '/assets/3.webp',
  'stock': 4,
  'price': 2190,
  'active': 1,
  'version': 0,
};
final order = <String, dynamic>{
  'id': 7,
  'name': 'Reader',
  'address': 'Test Road, Karachi',
  'phone': '03001234567',
  'lines': '[{"qty":1,"price":2190,"title":"Dune"}]',
  'discount': 219,
  'total': 1971,
  'state': 'Delivered',
  'events': [
    {'state': 'Delivered', 'created': '2026-12-22'},
  ],
  'choices': ['Return requested'],
};

class Sample extends Store {
  bool failStaff = false;
  final actions = <Json>[];
  Sample() {
    state = {
      'books': [
        book,
        {
          ...book,
          'id': 2,
          'title': 'Emma',
          'genre': 'Romance',
          'author': 'Jane Austen',
        },
      ],
      'account': {
        'name': 'Reader',
        'email': 'test@example.test',
        'address': 'Test Road, Karachi',
      },
      'role': 'admin',
      'orders': [order],
      'bag': [
        {...book, 'qty': 1},
      ],
      'saved': [],
      'eligible': [1],
      'challenge': {'question': '2 + 3', 'proof': 'sample'},
      'guides': [
        {
          'name': 'Help',
          'heading': 'Delivery',
          'lead': 'Demo',
          'sections': [
            ['Cash', 'No payment'],
          ],
        },
      ],
      'reviews': [
        {'book': 1, 'rating': 4, 'body': 'A good read', 'reporterTarget': 2},
      ],
    };
  }
  @override
  Future<void> sync([Json? change]) async {
    if (change == null) return;
    actions.add(change);
    if (change['action'] == 'save') {
      state['saved'] = change['saved'] == 1 ? [1] : [];
    }
  }

  @override
  Future<Json> request([Json? body, String path = '/api/store']) async {
    if (failStaff) throw Exception('Unable to load staff data');
    if (body != null) actions.add(body);
    return {
      'inventory': [book],
      'orders': [
        {
          ...order,
          'choices': ['Packed'],
          'state': 'Placed',
        },
      ],
      'reports': [
        {'book': 1, 'uid': 2, 'title': 'Dune', 'body': 'Reported text'},
      ],
      'stats': {'count': 1, 'sales': 1971},
      'customers': [
        {'id': 2, 'email': 'customer@example.test', 'blocked': 0},
      ],
    };
  }
}

Future<Sample> showShop(WidgetTester tester) async {
  final source = Sample();
  await tester.pumpWidget(MaterialApp(home: Shop(source: source)));
  await tester.pumpAndSettle();
  return source;
}

Future<void> press(WidgetTester tester, Finder f) async {
  await tester.ensureVisible(f.first);
  await tester.pumpAndSettle();
  await tester.tap(f.first);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets(
    'catalog search, saved items, review and add without switching tabs',
    (t) async {
      final s = await showShop(t);
      await t.enterText(find.byType(TextField).first, 'Dune');
      await t.pumpAndSettle();
      expect(find.text('Emma'), findsNothing);
      await press(t, find.byTooltip('Save Dune'));
      await press(t, find.text('Saved'));
      await press(t, find.text('Dune'));
      expect(find.text('A good read'), findsOneWidget);
      await press(t, find.text('Write a review'));
      await t.enterText(
        find.byType(TextFormField).last,
        'Interesting characters',
      );
      await press(t, find.text('Save'));
      expect(s.actions.last['action'], 'review');
      await press(t, find.text('Dune'));
      await press(t, find.textContaining('Add to bag'));
      expect(s.actions.last['action'], 'add');
      expect(find.text('Wishlist'), findsOneWidget);
    },
  );
  testWidgets('receipt details, return and profile save', (t) async {
    final s = await showShop(t);
    await press(t, find.text('Account'));
    await press(t, find.textContaining('Order #7'));
    expect(find.textContaining('Discount'), findsOneWidget);
    await press(t, find.text('Request return'));
    expect(s.actions.last['state'], 'Return requested');
    await t.drag(find.textContaining('Order #7'), const Offset(0, 650));
    await t.pumpAndSettle();
    await press(t, find.text('Edit profile and address'));
    await t.enterText(find.byType(TextFormField).first, 'Reader Two');
    await press(t, find.text('Save'));
    expect(s.actions.last['name'], 'Reader Two');
  });
  testWidgets('staff inventory, reports and suspension', (t) async {
    final s = await showShop(t);
    await press(t, find.byTooltip('Manage store'));
    await press(t, find.text('Inventory'));
    await press(t, find.text('Dune'));
    await press(t, find.text('Save'));
    expect(s.actions.last['version'], 0);
    await press(t, find.text('Reported reviews'));
    await press(t, find.text('Keep'));
    expect(s.actions.last['action'], 'keep');
    await press(t, find.text('Customers'));
    await press(t, find.text('Suspend'));
    expect(s.actions.last['blocked'], 1);
  });
  testWidgets('bag quantities, coupon, checkout and guides', (t) async {
    t.view.physicalSize = const Size(420, 1100);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.resetPhysicalSize);
    addTearDown(t.view.resetDevicePixelRatio);
    final s = await showShop(t);
    await press(t, find.text('Bag'));
    await press(t, find.byTooltip('Increase Dune'));
    expect(s.actions.last['qty'], 2);
    await t.enterText(find.byType(TextField).at(1), '03001234567');
    await t.enterText(find.byType(TextField).at(3), 'READ10');
    await t.enterText(find.byType(TextField).last, '5');
    await t.pumpAndSettle();
    await press(t, find.textContaining('Place order · Rs. 1971'));
    expect(s.actions.last['solution'], '5');
    expect(s.actions.last['phone'], '03001234567');
    await press(t, find.byTooltip('Reading guides and help'));
    await press(t, find.text('Help'));
    expect(find.text('No payment'), findsOneWidget);
  });
}
