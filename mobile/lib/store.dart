import 'dart:convert';
import 'dart:async';
import 'dart:io';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

typedef Json = Map<String, dynamic>;
const origin = String.fromEnvironment('STORE_ORIGIN');

class Book {
  final int id, stock, price, qty;
  final String title, author, genre, description, cover;
  Book(Json b)
    : id = b['id'],
      title = b['title'],
      author = b['author'],
      genre = b['genre'],
      description = b['description'],
      cover = b['cover'],
      price = b['price'],
      stock = b['stock'],
      qty = b['qty'] ?? 0;
}

class Store {
  Store({String endpoint = origin}) : originUrl = endpoint;
  final String originUrl;
  final client = HttpClient()..connectionTimeout = const Duration(seconds: 8);
  final vault = const FlutterSecureStorage();
  Json state = {};
  String? cookie;
  bool offline = false;
  List<Book> books(String name) => [
    for (final Json b in state[name] ?? []) Book(b),
  ];
  Future<Json> request([Json? body, String path = '/api/store']) async {
    final origin = originUrl;
    if (origin.isEmpty) throw Exception('Set STORE_ORIGIN to the server URL.');
    final uri = Uri.parse(origin);
    if (uri.scheme != 'https' &&
        !['localhost', '127.0.0.1', '10.0.2.2'].contains(uri.host)) {
      throw Exception('Use an HTTPS store URL.');
    }
    final req = await client.openUrl(
      body == null ? 'GET' : 'POST',
      uri.resolve(body == null ? path : '/action'),
    );
    req.followRedirects = false;
    cookie ??= await vault.read(key: '$origin/session');
    if (cookie != null) req.headers.set('Cookie', cookie!);
    if (body != null) {
      req.headers.contentType = ContentType.json;
      req.headers.set('X-Leaf-Client', 'mobile');
      req.write(
        jsonEncode({'csrf': state['csrf'], 'rev': state['rev'], ...body}),
      );
    }
    final response = await req.close().timeout(const Duration(seconds: 12));
    final text = await response
        .transform(utf8.decoder)
        .join()
        .timeout(const Duration(seconds: 12));
    if (response.statusCode == 429) {
      throw Exception('Please wait before retrying.');
    }
    if (response.headers.contentType?.mimeType != 'application/json') {
      throw Exception('Refresh the store and try again.');
    }
    final Json data = jsonDecode(text);
    if (response.statusCode != 200) {
      throw Exception(data['error'] ?? 'Please retry.');
    }
    if (response.cookies.isNotEmpty) {
      final c = response.cookies.first;
      cookie = '${c.name}=${c.value}';
      await vault.write(key: '$origin/session', value: cookie);
    }
    return data;
  }

  Future<void> sync([Json? change]) async {
    final origin = originUrl;
    try {
      if (change != null) {
        await request(change);
        if (change['action'] == 'signout') {
          state = {};
          cookie = null;
          await vault.delete(key: '$origin/session');
          await vault.delete(key: '$origin/cache');
        }
      }
      state = await request();
      offline = false;
      await vault.write(
        key: '$origin/cache',
        value: jsonEncode({
          for (final k in ['books', 'bag', 'saved']) k: state[k],
        }),
      );
    } catch (e) {
      if (e is! IOException && e is! TimeoutException) rethrow;
      offline = true;
      if (state.isEmpty) {
        state = jsonDecode(await vault.read(key: '$origin/cache') ?? '{}');
      }
      rethrow;
    }
  }
}
