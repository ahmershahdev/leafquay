part of 'main.dart';

Widget receipt(Json order, Future<void> Function(Json) submit) {
  final List lines = jsonDecode(order['lines']);
  return Card(
    child: ExpansionTile(
      title: Text("Order #${order['id']} · ${order['state']}"),
      subtitle: Text("Rs. ${order['total']} · Cash on delivery"),
      childrenPadding: const EdgeInsets.all(16),
      expandedCrossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text("${order['name']}\n${order['address']}\n${order['phone'] ?? ''}"),
        const Divider(),
        for (final l in lines)
          Text("${l['qty']} × ${l['title']}  ·  Rs. ${l['price'] * l['qty']}"),
        if (order['discount'] > 0) Text("Discount  −Rs. ${order['discount']}"),
        const Divider(),
        for (final item in order['events'])
          Text("${item['state']} · ${item['created']} UTC"),
        Wrap(
          children: [
            for (final state in order['choices'])
              TextButton(
                onPressed: () => submit({
                  'action': 'stage',
                  'id': order['id'],
                  'state': state,
                  'from': order['state'],
                }),
                child: Text(
                  const {
                        'Cancelled': 'Cancel order',
                        'Return requested': 'Request return',
                        'Returned': 'Accept return',
                        'Return declined': 'Decline return',
                      }[state] ??
                      'Mark $state',
                ),
              ),
          ],
        ),
      ],
    ),
  );
}

extension _ReaderFeatures on _ShopState {
  Future<void> editProfile() async {
    final account = store.state['account'];
    final fields = await showDialog<Json>(
      context: context,
      builder: (_) => RecordEditor(
        heading: 'Profile and delivery',
        values: account,
        labels: const {'name': 'Full name', 'address': 'Delivery address'},
      ),
    );
    if (fields != null && mounted) await sync({'action': 'profile', ...fields});
  }

  List<Widget> reviews(BuildContext ctx, Book b) {
    final rows = (store.state['reviews'] as List? ?? []).where(
      (r) => r['book'] == b.id,
    );
    return [
      title('Reader reviews'),
      if (rows.isEmpty) const Text('No reviews yet.'),
      for (final r in rows)
        ListTile(
          contentPadding: EdgeInsets.zero,
          title: Text("${r['rating']} / 5 · Verified reader"),
          subtitle: Text(r['body']),
          trailing: r['reporterTarget'] == null
              ? null
              : TextButton(
                  onPressed: () {
                    Navigator.pop(ctx);
                    sync({
                      'action': 'report',
                      'uid': r['reporterTarget'],
                      'id': b.id,
                    });
                  },
                  child: const Text('Report'),
                ),
        ),
      if ((store.state['eligible'] as List? ?? []).contains(b.id))
        OutlinedButton(
          onPressed: () async {
            final values = await showDialog<Json>(
              context: ctx,
              builder: (_) => const RecordEditor(
                heading: 'Review this book',
                values: {'rating': 5},
                labels: {'rating': 'Rating from 1 to 5', 'body': 'Your review'},
              ),
            );
            if (values != null && ctx.mounted) {
              Navigator.pop(ctx);
              await sync({'action': 'review', 'id': b.id, ...values});
            }
          },
          child: const Text('Write a review'),
        ),
    ];
  }

  void openGuides() {
    Navigator.push(
      context,
      MaterialPageRoute<void>(
        builder: (ctx) => Scaffold(
          appBar: AppBar(title: const Text('Guides and help')),
          body: ListView(
            children: [
              if (store.state['guides'] == null)
                const ListTile(
                  title: Text('Connect to the store for reading guides.'),
                ),
              for (final g in store.state['guides'] ?? [])
                ExpansionTile(
                  title: Text(g['name']),
                  expandedCrossAxisAlignment: CrossAxisAlignment.start,
                  childrenPadding: const EdgeInsets.all(20),
                  children: [
                    title(g['heading']),
                    Text(g['lead']),
                    for (final part in g['sections']) ...[
                      const SizedBox(height: 16),
                      Text(
                        part[0],
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
                      Text(part[1]),
                    ],
                  ],
                ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> openStaff() async {
    await Navigator.push(
      context,
      MaterialPageRoute<void>(builder: (_) => StaffScreen(store: store)),
    );
    if (mounted) await sync();
  }
}

class RecordEditor extends StatefulWidget {
  final String heading;
  final Json values;
  final Map<String, String> labels;
  const RecordEditor({
    super.key,
    required this.heading,
    required this.values,
    required this.labels,
  });
  @override
  State<RecordEditor> createState() => _EditorState();
}

class _EditorState extends State<RecordEditor> {
  final form = GlobalKey<FormState>();
  final Json changes = {};
  String? problem, filename;
  bool picking = false;
  late bool active = widget.values['active'] != 0;
  Future<void> pick() async {
    setState(() => picking = true);
    try {
      final file = await openFile(
        acceptedTypeGroups: [
          const XTypeGroup(
            label: 'Cover',
            extensions: ['jpg', 'jpeg', 'png', 'webp'],
            uniformTypeIdentifiers: [
              'public.jpeg',
              'public.png',
              'org.webmproject.webp',
            ],
          ),
        ],
      );
      if (file == null) return;
      if (await file.length() > 1500000) {
        throw Exception('Choose a cover under 1.5 MB.');
      }
      final ext = file.name.split('.').last.toLowerCase();
      final bytes = await file.readAsBytes();
      changes['image'] =
          "data:image/${ext == 'jpg' ? 'jpeg' : ext};base64,${base64Encode(bytes)}";
      filename = file.name;
      problem = null;
    } catch (e) {
      problem = e.toString();
    } finally {
      if (mounted) {
        setState(() => picking = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(widget.heading),
    scrollable: true,
    content: Form(
      key: form,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (final field in widget.labels.entries)
            Padding(
              padding: const EdgeInsets.only(top: 14),
              child: TextFormField(
                initialValue: widget.values[field.key]?.toString() ?? '',
                maxLines: ['address', 'description', 'body'].contains(field.key)
                    ? 3
                    : 1,
                keyboardType: ['rating', 'price', 'stock'].contains(field.key)
                    ? TextInputType.number
                    : TextInputType.text,
                decoration: InputDecoration(labelText: field.value),
                onSaved: (s) => changes[field.key] = s!.trim(),
                validator: (s) {
                  final text = s?.trim() ?? '';
                  if (text.isEmpty && field.key != 'address') return 'Required';
                  if (['rating', 'price', 'stock'].contains(field.key)) {
                    final n = int.tryParse(text);
                    if (n == null ||
                        n < (field.key == 'stock' ? 0 : 1) ||
                        (field.key == 'rating' && n > 5)) {
                      return 'Enter a valid number';
                    }
                  }
                  if (field.key == 'body' &&
                      (text.length < 3 || text.length > 600)) {
                    return 'Use 3 to 600 characters';
                  }
                  if (field.key == 'description' && text.length < 10) {
                    return 'Use at least 10 characters';
                  }
                  return null;
                },
              ),
            ),
          if (widget.labels.containsKey('stock')) ...[
            if (widget.values['id'] != null)
              SwitchListTile(
                title: const Text('Active'),
                value: active,
                onChanged: (v) => setState(() => active = v),
              ),
            OutlinedButton(
              onPressed: picking ? null : pick,
              child: Text(filename ?? 'Choose cover'),
            ),
            if (problem != null) Text(problem!),
          ],
        ],
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cancel'),
      ),
      FilledButton(
        onPressed: picking
            ? null
            : () {
                if (!form.currentState!.validate()) return;
                if (widget.labels.containsKey('stock')) {
                  if (widget.values['id'] == null && changes['image'] == null) {
                    setState(() => problem = 'Select a cover');
                    return;
                  }
                  changes['active'] = active ? 1 : 0;
                }
                form.currentState!.save();
                Navigator.pop(context, changes);
              },
        child: const Text('Save'),
      ),
    ],
  );
}

class StaffScreen extends StatefulWidget {
  final Store store;
  const StaffScreen({super.key, required this.store});
  @override
  State<StaffScreen> createState() => _StaffState();
}

class _StaffState extends State<StaffScreen> {
  Json data = {};
  String message = '';
  bool busy = false;
  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load([Json? change]) async {
    if (busy) return;
    setState(() {
      busy = true;
      message = '';
    });
    try {
      if (change != null) await widget.store.request(change);
      data = await widget.store.request(null, '/api/staff');
    } catch (e) {
      data = {};
      message = e.toString();
    } finally {
      if (mounted) {
        setState(() => busy = false);
      }
    }
  }

  Future<void> edit([Json book = const {}]) async {
    final fields = await showDialog<Json>(
      context: context,
      builder: (_) => RecordEditor(
        heading: book.isEmpty ? 'Add a book' : 'Edit book',
        values: book,
        labels: const {
          'title': 'Title',
          'author': 'Author',
          'genre': 'Genre',
          'description': 'Description',
          'price': 'Price in PKR',
          'stock': 'Stock',
        },
      ),
    );
    if (fields != null && mounted) {
      await load({
        'action': 'book',
        if (book.isNotEmpty) ...{'id': book['id'], 'version': book['version']},
        ...fields,
      });
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Manage store'),
      actions: [
        IconButton(
          tooltip: 'Reload',
          icon: const Icon(Icons.refresh),
          onPressed: busy ? null : () => load(),
        ),
      ],
    ),
    body: busy
        ? const Center(child: CircularProgressIndicator())
        : ListView(
            padding: const EdgeInsets.all(18),
            children: [
              if (message.isNotEmpty) Text(message),
              if (data['inventory'] != null)
                ExpansionTile(
                  title: const Text('Inventory'),
                  children: [
                    FilledButton(
                      onPressed: () => edit(),
                      child: const Text('Add a book'),
                    ),
                    for (final b in data['inventory'])
                      ListTile(
                        title: Text(b['title']),
                        subtitle: Text(
                          "${b['stock']} in stock · ${b['active'] == 1 ? 'Active' : 'Archived'}",
                        ),
                        onTap: () => edit(b),
                      ),
                  ],
                ),
              if (data['orders'] != null) ...[
                ListTile(
                  title: const Text('Delivered sales'),
                  subtitle: Text(
                    "${data['stats']['count']} orders · Rs. ${data['stats']['sales']}",
                  ),
                ),
                ExpansionTile(
                  title: const Text('Fulfilment'),
                  children: [for (final o in data['orders']) receipt(o, load)],
                ),
                ExpansionTile(
                  title: const Text('Reported reviews'),
                  children: [
                    for (final r in data['reports'])
                      Column(
                        children: [
                          ListTile(
                            title: Text(r['title']),
                            subtitle: Text(r['body']),
                          ),
                          Wrap(
                            children: [
                              for (final a in ['keep', 'remove'])
                                TextButton(
                                  onPressed: () => load({
                                    'action': a,
                                    'uid': r['uid'],
                                    'id': r['book'],
                                  }),
                                  child: Text(a == 'keep' ? 'Keep' : 'Remove'),
                                ),
                            ],
                          ),
                        ],
                      ),
                  ],
                ),
              ],
              if (data['customers'] != null)
                ExpansionTile(
                  title: const Text('Customers'),
                  children: [
                    for (final c in data['customers'])
                      ListTile(
                        title: Text(c['email']),
                        trailing: TextButton(
                          onPressed: () => load({
                            'action': 'block',
                            'uid': c['id'],
                            'blocked': 1 - c['blocked'],
                          }),
                          child: Text(
                            c['blocked'] == 1 ? 'Restore' : 'Suspend',
                          ),
                        ),
                      ),
                  ],
                ),
            ],
          ),
  );
}
