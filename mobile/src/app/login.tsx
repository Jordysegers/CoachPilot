// Inloggen als pop-up, zodat je na het inloggen terugkeert waar je was.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { AuthForm } from '../components/AuthForm';
import { useAuth } from '../lib/auth';
import { C } from '../lib/theme';

export default function Login() {
  const { uid } = useAuth();
  useEffect(() => {
    if (uid && router.canGoBack()) router.back();
  }, [uid]);
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        <AuthForm intro="Log in om te reageren, te beoordelen en mee te praten" />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
