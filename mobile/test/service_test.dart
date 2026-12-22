import 'dart:io';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:leafquay/store.dart';

void main() {
  test('rejects unsafe origins, throttling and JSON server errors', () async {
    FlutterSecureStorage.setMockInitialValues({});
    final unsafe = Store(endpoint: 'http://example.test');
    addTearDown(() => unsafe.client.close(force: true));
    await expectLater(
      unsafe.request(),
      throwsA(predicate((e) => e.toString().contains('HTTPS'))),
    );
    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    final store = Store(endpoint: 'http://127.0.0.1:${server.port}');
    addTearDown(() async {
      store.client.close(force: true);
      await server.close(force: true);
    });
    server.listen((r) async {
      r.response.statusCode = int.parse(r.uri.path.substring(1));
      r.response.headers.contentType = ContentType.json;
      r.response.write('{"error":"Invalid change"}');
      await r.response.close();
    });
    for (final item in {'/429': 'wait', '/400': 'Invalid change'}.entries) {
      await expectLater(
        store.request(null, item.key),
        throwsA(predicate((e) => e.toString().contains(item.value))),
      );
    }
  });
  test(
    'Flutter HTTP client checks out against SQLite and recovers offline',
    () async {
      FlutterSecureStorage.setMockInitialValues({});
      final dir = await Directory.systemTemp.createTemp('leaf-client-');
      final server = await Process.start(
        'node',
        ['server.js'],
        workingDirectory: '..',
        environment: {
          'PORT': '3396',
          'DATA_DIR': dir.path,
          'NODE_ENV': 'test',
          'RECAPTCHA_SITE_KEY': '',
          'RECAPTCHA_SECRET_KEY': '',
          'RESEND_API_KEY': '',
        },
      );
      const url = 'http://127.0.0.1:3396';
      final store = Store(endpoint: url);
      final second = Store(endpoint: url);
      addTearDown(() async {
        store.client.close(force: true);
        second.client.close(force: true);
        server.kill();
        await server.exitCode;
        await dir.delete(recursive: true);
      });
      server.stderr.drain<void>();
      await server.stdout.first.timeout(const Duration(seconds: 90));
      Json proof() {
        final c = store.state['challenge'];
        return {
          'proof': c['proof'],
          'solution': (c['question'] as String)
              .split(' + ')
              .map(int.parse)
              .reduce((a, b) => a + b)
              .toString(),
        };
      }

      await store.sync();
      expect(store.books('books'), hasLength(64));
      await expectLater(store.request(null, '/api/staff'), throwsException);
      final book = store.books('books').first;
      await store.sync({'action': 'add', 'id': book.id});
      expect(store.books('bag').single.qty, 1);
      final file = File('${dir.path}/${store.state["account"]["mailbox"]}');
      await store.sync({
        'action': 'code',
        'email': 'flutter@example.test',
        ...proof(),
      });
      await store.sync({
        'action': 'verify',
        'code': (await file.readAsLines())[1],
      });
      await store.sync({
        'action': 'checkout',
        'quote': store.state['quote'],
        'key': store.state['key'],
        'coupon': 'READ10',
        'phone': '03001234567',
        'name': 'Demo Reader',
        'address': 'Sample Road, Karachi',
        ...proof(),
      });
      expect(
        store.state['orders'].single['total'],
        book.price - book.price ~/ 10,
      );
      expect(store.books('bag'), isEmpty);
      await store.sync({'action': 'signout'});
      expect(store.state['account']['email'], isNull);
      server.kill();
      await server.exitCode;
      await expectLater(second.sync(), throwsA(isA<IOException>()));
      expect(second.offline, isTrue);
      expect(second.books('books'), hasLength(64));
      expect(second.state.containsKey('account'), isFalse);
    },
  );
}
