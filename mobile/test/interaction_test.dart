import 'dart:async';
import 'dart:typed_data';
import 'package:file_selector_platform_interface/file_selector_platform_interface.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:leafquay/main.dart';
import 'package:leafquay/store.dart';
import 'workflows_test.dart' show Sample, press, showShop;

class Picker extends FileSelectorPlatform {
  XFile? next;
  @override
  Future<XFile?> openFile({
    List<XTypeGroup>? acceptedTypeGroups,
    String? initialDirectory,
    String? confirmButtonText,
  }) async => next;
}

class Slow extends Sample {
  final pending = Completer<void>();
  int calls = 0;
  @override
  Future<void> sync([Json? change]) {
    calls++;
    return pending.future;
  }
}

void main() {
  setUp(() {
    final v = TestWidgetsFlutterBinding.instance.platformDispatcher.views.first;
    v.physicalSize = const Size(800, 1300);
    v.devicePixelRatio = 1;
    addTearDown(v.resetPhysicalSize);
    addTearDown(v.resetDevicePixelRatio);
  });
  testWidgets('sort, filter, flag a review and refresh', (t) async {
    final s = await showShop(t);
    for (final option in [
      'Title',
      'Newest',
      'Price low first',
      'Price high first',
    ]) {
      await press(t, find.byType(DropdownButton<String>));
      await press(t, find.text(option).last);
      expect(find.text(option), findsOneWidget);
    }
    await press(t, find.text('Romance').first);
    expect(find.text('Dune'), findsNothing);
    await press(t, find.text('Emma'));
    expect(find.text('No reviews yet.'), findsOneWidget);
    await t.binding.handlePopRoute();
    await t.pumpAndSettle();
    await press(t, find.text('All books'));
    await press(t, find.text('Dune'));
    await press(t, find.text('Report'));
    expect(s.actions.last['action'], 'report');
    await press(t, find.byTooltip('Refresh'));
    final done = t
        .state<RefreshIndicatorState>(find.byType(RefreshIndicator))
        .show();
    await t.pumpAndSettle();
    await done;
  });
  testWidgets('sign in from bag, change address identity and sign out', (
    t,
  ) async {
    final s = Sample();
    s.state['orders'] = [];
    s.state['account'] = {'mailbox': 'mail-demo.txt'};
    await t.pumpWidget(MaterialApp(home: Shop(source: s)));
    await t.pumpAndSettle();
    await press(t, find.text('Bag'));
    await press(t, find.text('Verify email to check out'));
    expect(find.text('No orders yet.'), findsOneWidget);
    await t.enterText(find.byType(TextField).first, 'test@example.test');
    await press(t, find.text('Get sign-in code'));
    expect(find.textContaining('mail-demo.txt'), findsOneWidget);
    await press(t, find.text('Change email or resend'));
    await press(t, find.text('Get sign-in code'));
    s.state['account'] = {'email': 'test@example.test'};
    await t.enterText(find.byType(TextField).first, 'abc123');
    await press(t, find.text('Verify email'));
    expect(s.actions.last['code'], 'abc123');
    await press(t, find.text('Change email'));
    await press(t, find.text('Keep current email'));
    s.state['account'] = {};
    s.state.remove('challenge');
    s.state.remove('guides');
    await press(t, find.text('Sign out'));
    expect(find.textContaining('Google verification'), findsOneWidget);
    await press(t, find.byTooltip('Reading guides and help'));
    expect(find.textContaining('Connect to the store'), findsOneWidget);
  });
  testWidgets('prevent duplicate refresh and tolerate disposal', (t) async {
    final s = Slow();
    await t.pumpWidget(MaterialApp(home: Shop(source: s)));
    final refresh = t.widget<RefreshIndicator>(find.byType(RefreshIndicator));
    await refresh.onRefresh();
    expect(s.calls, 1);
    await t.pumpWidget(const SizedBox.shrink());
    s.pending.complete();
    await t.pump();
    expect(t.takeException(), isNull);
  });
  testWidgets('validate ratings and comments', (t) async {
    await showShop(t);
    await press(t, find.text('Dune'));
    await press(t, find.text('Write a review'));
    await t.enterText(find.byType(TextFormField).first, '6');
    await t.enterText(find.byType(TextFormField).last, 'x');
    await press(t, find.text('Save'));
    expect(find.text('Enter a valid number'), findsOneWidget);
    expect(find.text('Use 3 to 600 characters'), findsOneWidget);
    await press(t, find.text('Cancel'));
  });
  testWidgets('staff reload, archive, create with a file and pack', (t) async {
    t.view.physicalSize = const Size(800, 1300);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.resetPhysicalSize);
    addTearDown(t.view.resetDevicePixelRatio);
    final original = FileSelectorPlatform.instance;
    final picker = Picker();
    FileSelectorPlatform.instance = picker;
    addTearDown(() => FileSelectorPlatform.instance = original);
    final s = await showShop(t);
    s.failStaff = true;
    await press(t, find.byTooltip('Manage store'));
    expect(find.textContaining('Unable to load staff'), findsOneWidget);
    s.failStaff = false;
    final reload = t
        .widget<IconButton>(find.widgetWithIcon(IconButton, Icons.refresh))
        .onPressed!;
    reload();
    reload();
    await t.pumpAndSettle();
    await press(t, find.text('Inventory'));
    await press(t, find.text('Dune'));
    await press(t, find.text('Active'));
    await press(t, find.text('Save'));
    expect(s.actions.last['active'], 0);
    if (find.text('Add a book').evaluate().isEmpty) {
      await press(t, find.text('Inventory'));
    }
    await press(t, find.text('Add a book'));
    await press(t, find.text('Save'));
    expect(find.text('Required'), findsWidgets);
    final fields = find.byType(TextFormField);
    for (var i = 0; i < 6; i++) {
      await t.enterText(
        fields.at(i),
        ['Title', 'Author', 'Genre', 'Short', '250', '5'][i],
      );
    }
    await press(t, find.text('Save'));
    expect(find.text('Use at least 10 characters'), findsOneWidget);
    await t.enterText(fields.at(3), 'A new title for the catalog.');
    await press(t, find.text('Save'));
    expect(find.text('Select a cover'), findsOneWidget);
    await press(t, find.text('Choose cover'));
    picker.next = XFile.fromData(
      Uint8List(1500001),
      path: 'large.png',
      length: 1500001,
    );
    await press(t, find.text('Choose cover'));
    expect(find.textContaining('under 1.5 MB'), findsOneWidget);
    picker.next = XFile.fromData(
      Uint8List.fromList([1, 2, 3]),
      path: 'small.jpg',
      length: 3,
    );
    await press(t, find.text('Choose cover'));
    await press(t, find.text('Save'));
    expect(s.actions.last['image'], 'data:image/jpeg;base64,AQID');
    await press(t, find.text('Fulfilment'));
    await press(t, find.textContaining('Order #7'));
    await press(t, find.text('Mark Packed'));
    expect(s.actions.last['state'], 'Packed');
    await t.binding.handlePopRoute();
    await t.pumpAndSettle();
    expect(find.text('Leafquay'), findsOneWidget);
  });
}
