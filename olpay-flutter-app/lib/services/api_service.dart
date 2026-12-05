import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class ApiService {
  static const String _tokenKey = 'MERCHANT_TOKEN';
  static const String _serverUrlKey = 'SERVER_URL';
  static const String _apiKeyKey = 'API_KEY';

  String _baseUrl = 'http://10.0.2.2:4000';
  String? _token;
  String? _apiKey;

  static final ApiService _instance = ApiService._internal();
  factory ApiService() => _instance;
  ApiService._internal();

  Future<void> initialize() async {
    final prefs = await SharedPreferences.getInstance();
    String raw = prefs.getString(_serverUrlKey) ?? '';
    if (raw.isEmpty) {
      raw = 'http://10.0.2.2:4000';
      await prefs.setString(_serverUrlKey, raw);
    }
    _baseUrl = _normalizeUrl(raw);
    _token = prefs.getString(_tokenKey);
    _apiKey = prefs.getString(_apiKeyKey);
    if (_apiKey == null || _apiKey!.isEmpty) {
      _apiKey = 'olpay_live_demo_key_qwinshop';
      await prefs.setString(_apiKeyKey, _apiKey!);
    }
    if (_token == null || _token!.isEmpty) {
      await login('qwinshop@gmail.com', 'password123');
    }
  }

  Future<void> ensureLoggedIn() async {
    if (_token != null && _token!.isNotEmpty) return;
    await login('qwinshop@gmail.com', 'password123');
  }

  String _normalizeUrl(String url) {
    url = url.trim();
    if (url.isEmpty) return 'http://10.0.2.2:4000';
    url = url.replaceAll(RegExp(r'/api/v1/sms-sync/?$'), '');
    url = url.replaceAll(RegExp(r'/api/?$'), '');
    url = url.replaceAll(RegExp(r'/+$'), '');
    return url;
  }

  String get baseUrl => _baseUrl;
  bool get isLoggedIn => _token != null && _token!.isNotEmpty;
  String? get token => _token;

  Future<void> saveServerUrl(String url) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_serverUrlKey, url);
    _baseUrl = _normalizeUrl(url);
  }

  Future<void> saveApiKey(String key) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_apiKeyKey, key);
    _apiKey = key;
  }

  Future<String> getServerUrl() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_serverUrlKey) ?? '';
  }

  Future<String> getApiKey() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_apiKeyKey) ?? '';
  }

  Future<void> logout() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_tokenKey);
    _token = null;
  }

  Map<String, String> _headers({bool auth = false}) {
    final headers = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (_apiKey != null && _apiKey!.isNotEmpty) {
      headers['X-API-Key'] = _apiKey!;
    }
    if (auth && _token != null) {
      headers['Authorization'] = 'Bearer $_token';
    }
    return headers;
  }

  Future<ApiResponse> get(String path, {bool auth = false}) async {
    try {
      if (auth && (_token == null || _token!.isEmpty)) {
        await ensureLoggedIn();
      }
      final uri = Uri.parse('$_baseUrl/api$path');
      final res = await http
          .get(uri, headers: _headers(auth: auth))
          .timeout(const Duration(seconds: 15));
      return ApiResponse(res.statusCode, res.body);
    } catch (e) {
      return ApiResponse(0, '{"message": "Connection failed. Check server URL."}');
    }
  }

  Future<ApiResponse> post(String path, Map<String, dynamic> body,
      {bool auth = false}) async {
    try {
      if (auth && (_token == null || _token!.isEmpty)) {
        await ensureLoggedIn();
      }
      final uri = Uri.parse('$_baseUrl/api$path');
      final res = await http
          .post(uri,
              headers: _headers(auth: auth), body: jsonEncode(body))
          .timeout(const Duration(seconds: 15));
      return ApiResponse(res.statusCode, res.body);
    } catch (e) {
      return ApiResponse(0, '{"message": "Connection failed."}');
    }
  }

  String? _lastError;
  String? get lastError => _lastError;

  Future<bool> login(String email, String password) async {
    _lastError = null;
    final res = await post('/auth/login', {'email': email, 'password': password});
    if (res.isSuccess) {
      try {
        final data = jsonDecode(res.body);
        if (data['token'] != null) {
          _token = data['token'];
          final prefs = await SharedPreferences.getInstance();
          await prefs.setString(_tokenKey, _token!);
          return true;
        }
      } catch (e) {
        _lastError = 'Data parsing failed.';
      }
    } else {
      _lastError = errorMessage(res.body);
    }
    return false;
  }

  String errorMessage(String body) {
    try {
      return jsonDecode(body)['message'] ?? 'Unknown error';
    } catch (_) {
      return 'Request failed';
    }
  }
}

class ApiResponse {
  final int statusCode;
  final String body;

  ApiResponse(this.statusCode, this.body);

  bool get isSuccess => statusCode >= 200 && statusCode < 300;

  String get message => json['message']?.toString() ?? '';

  Map<String, dynamic> get json {
    try {
      return jsonDecode(body) as Map<String, dynamic>;
    } catch (_) {
      return {};
    }
  }

  List<dynamic> jsonList(String key) {
    try {
      final data = jsonDecode(body);
      return data[key] as List<dynamic>? ?? [];
    } catch (_) {
      return [];
    }
  }
}
