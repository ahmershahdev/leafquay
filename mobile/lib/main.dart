import 'package:material_ui/material_ui.dart';
import 'store.dart';
import 'dart:convert';
import 'package:file_selector/file_selector.dart';
part 'features.dart';

void main() => runApp(const Leafquay());
const pine = Color(0xff104937);

class Leafquay extends StatelessWidget {
  const Leafquay({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Leafquay',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      colorScheme: ColorScheme.fromSeed(seedColor: pine, primary: pine),
      scaffoldBackgroundColor: const Color(0xfffffcf5),
      inputDecorationTheme: const InputDecorationTheme(
        border: OutlineInputBorder(),
      ),
    ),
    home: const Shop(),
  );
}

class Shop extends StatefulWidget {
  const Shop({super.key, this.source});
  final Store? source;
  @override
  State<Shop> createState() => _ShopState();
}

class _ShopState extends State<Shop> {
  late final store = widget.source ?? Store();
  String sort = 'Staff picks';
  bool changing = false;
  final phone = TextEditingController(), solution = TextEditingController();
  final email = TextEditingController(), code = TextEditingController();
  bool sent = false;
  final name = TextEditingController(),
      address = TextEditingController(),
      coupon = TextEditingController(),
      search = TextEditingController();
  int tab = 0;
  bool busy = false;
  String genre = '', error = '';
  @override
  void initState() {
    super.initState();
    sync();
  }

  @override
  void dispose() {
    for (final c in [
      name,
      address,
      coupon,
      search,
      email,
      code,
      phone,
      solution,
    ]) {
      c.dispose();
    }
    store.client.close(force: true);
    super.dispose();
  }

  Future<void> sync([Json? data, int? next]) async {
    if (busy) return;
    setState(() {
      busy = true;
      error = '';
    });
    try {
      if (data != null && ['checkout', 'code'].contains(data['action'])) {
        data['proof'] = store.state['challenge']?['proof'];
        data['solution'] = solution.text;
      }
      await store.sync(data);
      if (!mounted) return;
      if (data?['action'] == 'profile') {
        name.text = store.state['account']['name'];
        address.text = store.state['account']['address'];
      }
      if (mounted && data?['action'] == 'add') {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Added to bag')));
      }
      solution.clear();
      if (data?['action'] == 'code') sent = true;
      if (data?['action'] == 'verify' || data?['action'] == 'signout') {
        sent = false;
        changing = false;
        email.clear();
        code.clear();
        name.clear();
        address.clear();
        phone.clear();
      }
      if (name.text.isEmpty) name.text = store.state['account']?['name'] ?? '';
      if (address.text.isEmpty) {
        address.text = store.state['account']?['address'] ?? '';
      }
      if (next != null) tab = next;
      if (data?['action'] == 'checkout') {
        name.clear();
        address.clear();
        coupon.clear();
      }
    } catch (e) {
      error = store.offline
          ? 'Offline · Refresh before ordering'
          : e.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) {
        setState(() {
          busy = false;
        });
      }
    }
  }

  Widget cover(Book b, double width) => ClipRRect(
    borderRadius: BorderRadius.circular(5),
    child: Image.network(
      '$origin${b.cover}',
      fit: BoxFit.cover,
      width: width,
      height: width * 1.35,
      errorBuilder: (_, error, trace) => SizedBox(
        width: width,
        height: width * 1.35,
        child: const Icon(Icons.menu_book),
      ),
    ),
  );
  Widget title(String s) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 14),
    child: Text(
      s,
      style: const TextStyle(fontFamily: 'serif', fontSize: 30, color: pine),
    ),
  );
  void detail(Book b) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (ctx) => SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(child: cover(b, 140)),
            title(b.title),
            Text('${b.author} · ${b.genre}'),
            const SizedBox(height: 16),
            Text(b.description),
            Text('${b.stock} copies available'),
            const SizedBox(height: 18),
            FilledButton.icon(
              onPressed: b.stock == 0 || store.offline
                  ? null
                  : () {
                      Navigator.pop(ctx);
                      sync({'action': 'add', 'id': b.id});
                    },
              icon: const Icon(Icons.shopping_bag_outlined),
              label: Text(
                b.stock == 0 ? 'Out of stock' : 'Add to bag · Rs. ${b.price}',
              ),
            ),
            ...reviews(ctx, b),
          ],
        ),
      ),
    );
  }

  List<Widget> catalog() {
    final List saved = store.state['saved'] ?? [];
    final books = store.books('books');
    final result = books
        .where(
          (b) => tab == 1
              ? saved.contains(b.id)
              : (genre.isEmpty || genre == b.genre) &&
                    '${b.title} ${b.author} ${b.description} ${b.genre}'
                        .toLowerCase()
                        .contains(search.text.trim().toLowerCase()),
        )
        .toList();
    result.sort(
      (a, b) => switch (sort) {
        'Price low first' => a.price.compareTo(b.price),
        'Price high first' => b.price.compareTo(a.price),
        'Newest' => b.id.compareTo(a.id),
        'Title' => a.title.compareTo(b.title),
        _ => books.indexOf(a).compareTo(books.indexOf(b)),
      },
    );
    return [
      if (tab == 0) ...[
        ClipRRect(
          borderRadius: BorderRadius.circular(16),
          child: Image.network(
            '$origin/assets/harbor-small.webp',
            height: 144,
            fit: BoxFit.cover,
            alignment: Alignment.centerRight,
            errorBuilder: (_, e, t) => const SizedBox.shrink(),
          ),
        ),
        title('Find your next great read.'),
        TextField(
          controller: search,
          onChanged: (_) => setState(() {}),
          decoration: const InputDecoration(
            hintText: 'Search books, authors…',
            labelText: 'Search books',
            prefixIcon: Icon(Icons.search),
          ),
        ),
        DropdownButton<String>(
          value: sort,
          isExpanded: true,
          items: const [
            'Staff picks',
            'Title',
            'Newest',
            'Price low first',
            'Price high first',
          ].map((s) => DropdownMenuItem(value: s, child: Text(s))).toList(),
          onChanged: (s) => setState(() => sort = s ?? sort),
        ),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              for (final g in {'', ...books.map((b) => b.genre)})
                Padding(
                  padding: const EdgeInsets.fromLTRB(0, 12, 8, 12),
                  child: ChoiceChip(
                    label: Text(g.isEmpty ? 'All books' : g),
                    selected: g == genre,
                    onSelected: (_) => setState(() => genre = g),
                  ),
                ),
            ],
          ),
        ),
      ] else
        title('Wishlist'),
      if (result.isEmpty && !busy)
        Text(
          tab == 0 ? 'No matching books.' : 'Save a book with the heart icon.',
        ),
      for (final b in result)
        Card(
          color: const Color(0xfff6f2e9),
          elevation: 0,
          child: ListTile(
            contentPadding: const EdgeInsets.all(12),
            leading: cover(b, 42),
            title: Text(b.title),
            subtitle: Text('${b.author}\nRs. ${b.price}'),
            isThreeLine: true,
            onTap: () => detail(b),
            trailing: IconButton(
              tooltip: '${saved.contains(b.id) ? 'Unsave' : 'Save'} ${b.title}',
              onPressed: () => sync({
                'action': 'save',
                'id': b.id,
                'saved': saved.contains(b.id) ? 0 : 1,
              }),
              icon: Icon(
                saved.contains(b.id) ? Icons.favorite : Icons.favorite_border,
              ),
            ),
          ),
        ),
    ];
  }

  Widget securityCheck() {
    final question = store.state['challenge']?['question'];
    if (question == null) {
      return const Text(
        'For Google verification, please complete this step in the web store.',
      );
    }
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: TextField(
        controller: solution,
        keyboardType: TextInputType.number,
        decoration: InputDecoration(labelText: 'Security check · $question ='),
      ),
    );
  }

  List<Widget> bag() {
    final lines = store.books('bag');
    final total = lines.fold<int>(0, (v, b) => v + b.qty * b.price);
    final discount = coupon.text.trim().toUpperCase() == 'READ10'
        ? total ~/ 10
        : 0;
    return [
      title('Shopping bag'),
      if (lines.isEmpty) const Text('Your bag is empty.'),
      for (final b in lines)
        ListTile(
          contentPadding: EdgeInsets.zero,
          leading: cover(b, 40),
          title: Text(b.title),
          subtitle: Text('${b.qty} × Rs. ${b.price}'),
          trailing: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (final n in [-1, 1])
                IconButton(
                  tooltip: '${n == 1 ? 'Increase' : 'Decrease'} ${b.title}',
                  onPressed: n == 1 && b.qty >= b.stock
                      ? null
                      : () => sync({
                          'action': 'qty',
                          'id': b.id,
                          'qty': b.qty + n,
                        }),
                  icon: Icon(n == 1 ? Icons.add : Icons.remove),
                ),
            ],
          ),
        ),
      if (lines.isNotEmpty && store.state['account']?['email'] == null)
        FilledButton(
          onPressed: () => setState(() => tab = 3),
          child: const Text('Verify email to check out'),
        )
      else if (lines.isNotEmpty) ...[
        title('Cash on delivery'),
        const Text('Demo only. No charge or shipment.'),
        for (final pair in [
          (name, 'Full name'),
          (phone, 'Mobile number · 0300 1234567'),
          (address, 'Delivery address with city and postal code'),
          (coupon, 'Coupon (optional)'),
        ])
          Padding(
            padding: const EdgeInsets.only(top: 16),
            child: TextField(
              controller: pair.$1,
              onChanged: (_) => setState(() {}),
              decoration: InputDecoration(labelText: pair.$2),
            ),
          ),
        securityCheck(),
        FilledButton(
          onPressed:
              store.offline || store.state['challenge']?['question'] == null
              ? null
              : () => sync({
                  'action': 'checkout',
                  'phone': phone.text,
                  'name': name.text,
                  'address': address.text,
                  'coupon': coupon.text,
                  'quote': store.state['quote'],
                  'key': store.state['key'],
                }, 3),
          child: Text('Place order · Rs. ${total - discount}'),
        ),
      ],
    ];
  }

  List<Widget> orders() {
    final List data = store.state['orders'] ?? [];
    return [
      title('Account'),
      if (store.state['account']?['email'] != null && !changing) ...[
        Text(store.state['account']['email']),
        TextButton(
          onPressed: editProfile,
          child: const Text('Edit profile and address'),
        ),
        TextButton(
          onPressed: () => setState(() => changing = true),
          child: const Text('Change email'),
        ),
        TextButton(
          onPressed: () => sync({'action': 'signout'}),
          child: const Text('Sign out'),
        ),
      ] else if (!sent) ...[
        if (changing)
          TextButton(
            onPressed: () => setState(() => changing = false),
            child: const Text('Keep current email'),
          ),
        TextField(
          controller: email,
          keyboardType: TextInputType.emailAddress,
          decoration: const InputDecoration(
            labelText: 'Email address',
            hintText: 'reader@example.com',
          ),
        ),
        securityCheck(),
        TextButton(
          onPressed: store.state['challenge']?['question'] == null
              ? null
              : () => sync({'action': 'code', 'email': email.text}),
          child: const Text('Get sign-in code'),
        ),
      ] else ...[
        Text(
          store.state['account']?['mailbox'] == null
              ? 'Check your email.'
              : 'Local demo mailbox · ${store.state['account']['mailbox']}',
        ),
        TextField(
          controller: code,
          decoration: const InputDecoration(labelText: 'Verification code'),
        ),
        FilledButton(
          onPressed: () => sync({'action': 'verify', 'code': code.text}),
          child: const Text('Verify email'),
        ),
        TextButton(
          onPressed: () => setState(() => sent = false),
          child: const Text('Change email or resend'),
        ),
      ],
      title('My orders'),
      if (data.isEmpty) const Text('No orders yet.'),
      for (final o in data) receipt(o, (data) => sync(data)),
    ];
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text(
        'Leafquay',
        style: TextStyle(fontFamily: 'serif', fontSize: 28, color: pine),
      ),
      leading: const Icon(Icons.auto_stories, color: pine),
      actions: [
        if (['admin', 'support', 'stock'].contains(store.state['role']))
          IconButton(
            tooltip: 'Manage store',
            onPressed: busy ? null : openStaff,
            icon: const Icon(Icons.store_outlined),
          ),
        IconButton(
          tooltip: 'Reading guides and help',
          onPressed: openGuides,
          icon: const Icon(Icons.help_outline),
        ),
        IconButton(
          tooltip: 'Refresh',
          onPressed: busy ? null : () => sync(),
          icon: const Icon(Icons.refresh),
        ),
      ],
    ),
    body: SafeArea(
      child: Column(
        children: [
          if (busy) const LinearProgressIndicator(),
          if (error.isNotEmpty)
            Padding(
              padding: const EdgeInsets.all(12),
              child: Text(
                error,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
            ),
          Expanded(
            child: AbsorbPointer(
              absorbing: busy,
              child: RefreshIndicator(
                onRefresh: () => sync(),
                child: ListView(
                  key: ValueKey(tab),
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.all(16),
                  children: tab < 2
                      ? catalog()
                      : tab == 2
                      ? bag()
                      : orders(),
                ),
              ),
            ),
          ),
        ],
      ),
    ),
    bottomNavigationBar: NavigationBar(
      selectedIndex: tab,
      onDestinationSelected: (i) => setState(() => tab = i),
      destinations: const [
        NavigationDestination(icon: Icon(Icons.menu_book), label: 'Books'),
        NavigationDestination(
          icon: Icon(Icons.favorite_outline),
          label: 'Saved',
        ),
        NavigationDestination(
          icon: Icon(Icons.shopping_bag_outlined),
          label: 'Bag',
        ),
        NavigationDestination(
          icon: Icon(Icons.person_outline),
          label: 'Account',
        ),
      ],
    ),
  );
}
