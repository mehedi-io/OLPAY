import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'theme/app_theme.dart';
import 'services/api_service.dart';
import 'screens/merchant_shell.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Set preferred orientations
  await SystemChrome.setPreferredOrientations([
    DeviceOrientation.portraitUp,
    DeviceOrientation.portraitDown,
  ]);

  // Set status bar style
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: AppColors.header,
    statusBarIconBrightness: Brightness.light,
    systemNavigationBarColor: AppColors.surface,
    systemNavigationBarIconBrightness: Brightness.dark,
  ));

  await ApiService().initialize();

  runApp(const OlpayApp());
}

class OlpayApp extends StatelessWidget {
  const OlpayApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'OLPAY Business',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.theme,
      home: const MerchantShell(),
    );
  }
}
