import 'package:flutter_test/flutter_test.dart';
import 'package:leafquay/store.dart';

import 'package:leafquay/main.dart' as app;

void main() {
  testWidgets('configuration error and empty bag', (tester) async {
    app.main();
    await tester.pumpAndSettle();
    expect(find.textContaining('STORE_ORIGIN'), findsOneWidget);
    await tester.tap(find.text('Bag'));
    await tester.pumpAndSettle();
    expect(find.text('Your bag is empty.'), findsOneWidget);
  });
  test('catalog and bag quantities', () {
    final row = {
      'id': 1,
      'title': 'Book',
      'author': 'Writer',
      'description': 'Example',
      'genre': 'Fiction',
      'stock': 5,
      'price': 200,
      'cover': '/assets/1.webp',
    };
    expect(Book(row).qty, 0);
    expect(Book({...row, 'qty': 2}).qty, 2);
  });
}
