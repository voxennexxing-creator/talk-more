
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
    ScrollView,
  ActivityIndicator,
  Modal,
  FlatList,
} from 'react-native';

import {
  getAuth,
  onAuthStateChanged,
  signInWithPhoneNumber,
} from '@react-native-firebase/auth';

type Screen = 'welcome' | 'phone' | 'code' | 'verified';
type Country = {
  name: string;
  flag: string;
  dialCode: string;
};

const countries: Country[] = [
  { name: 'Nigeria', flag: '🇳🇬', dialCode: '+234' },
  { name: 'United States', flag: '🇺🇸', dialCode: '+1' },
  { name: 'United Kingdom', flag: '🇬🇧', dialCode: '+44' },
  { name: 'Canada', flag: '🇨🇦', dialCode: '+1' },
  { name: 'Ghana', flag: '🇬🇭', dialCode: '+233' },
  { name: 'South Africa', flag: '🇿🇦', dialCode: '+27' },
  { name: 'Kenya', flag: '🇰🇪', dialCode: '+254' },
  { name: 'Uganda', flag: '🇺🇬', dialCode: '+256' },
  { name: 'Tanzania', flag: '🇹🇿', dialCode: '+255' },
  { name: 'Rwanda', flag: '🇷🇼', dialCode: '+250' },
  { name: 'Egypt', flag: '🇪🇬', dialCode: '+20' },
  { name: 'Morocco', flag: '🇲🇦', dialCode: '+212' },
  { name: 'India', flag: '🇮🇳', dialCode: '+91' },
  { name: 'Pakistan', flag: '🇵🇰', dialCode: '+92' },
  { name: 'Bangladesh', flag: '🇧🇩', dialCode: '+880' },
  { name: 'China', flag: '🇨🇳', dialCode: '+86' },
  { name: 'Japan', flag: '🇯🇵', dialCode: '+81' },
  { name: 'South Korea', flag: '🇰🇷', dialCode: '+82' },
  { name: 'Singapore', flag: '🇸🇬', dialCode: '+65' },
  { name: 'Malaysia', flag: '🇲🇾', dialCode: '+60' },
  { name: 'Indonesia', flag: '🇮🇩', dialCode: '+62' },
  { name: 'Philippines', flag: '🇵🇭', dialCode: '+63' },
  { name: 'Australia', flag: '🇦🇺', dialCode: '+61' },
  { name: 'New Zealand', flag: '🇳🇿', dialCode: '+64' },
  { name: 'Germany', flag: '🇩🇪', dialCode: '+49' },
  { name: 'France', flag: '🇫🇷', dialCode: '+33' },
  { name: 'Spain', flag: '🇪🇸', dialCode: '+34' },
  { name: 'Italy', flag: '🇮🇹', dialCode: '+39' },
  { name: 'Netherlands', flag: '🇳🇱', dialCode: '+31' },
  { name: 'Belgium', flag: '🇧🇪', dialCode: '+32' },
  { name: 'Switzerland', flag: '🇨🇭', dialCode: '+41' },
  { name: 'Sweden', flag: '🇸🇪', dialCode: '+46' },
  { name: 'Norway', flag: '🇳🇴', dialCode: '+47' },
  { name: 'Ireland', flag: '🇮🇪', dialCode: '+353' },
  { name: 'Portugal', flag: '🇵🇹', dialCode: '+351' },
  { name: 'Turkey', flag: '🇹🇷', dialCode: '+90' },
  { name: 'United Arab Emirates', flag: '🇦🇪', dialCode: '+971' },
  { name: 'Saudi Arabia', flag: '🇸🇦', dialCode: '+966' },
  { name: 'Qatar', flag: '🇶🇦', dialCode: '+974' },
  { name: 'Israel', flag: '🇮🇱', dialCode: '+972' },
  { name: 'Brazil', flag: '🇧🇷', dialCode: '+55' },
  { name: 'Mexico', flag: '🇲🇽', dialCode: '+52' },
  { name: 'Argentina', flag: '🇦🇷', dialCode: '+54' },
  { name: 'Jamaica', flag: '🇯🇲', dialCode: '+1' },
];

export default function App() {
  const [screen, setScreen] = useState<Screen>('welcome');
  const [phone, setPhone] = useState('');
    const [selectedCountry, setSelectedCountry] = useState<Country>(
    countries[0]
  );
  const [countryModal, setCountryModal] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');
  const [code, setCode] = useState('');
  const [confirmation, setConfirmation] = useState<any>(null);
  const [verifiedPhone, setVerifiedPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(getAuth(), user => {
      if (user) {
        setVerifiedPhone(user.phoneNumber || '');
        setScreen('verified');
      }
    });

    return unsubscribe;
  }, []);

  const getErrorMessage = (err: any) => {
    switch (err?.code) {
      case 'auth/invalid-phone-number':
        return 'That phone number is invalid. Check it and try again.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Please try again later.';
      case 'auth/invalid-verification-code':
        return 'That code is incorrect. Please check it.';
      case 'auth/session-expired':
        return 'Your code has expired. Request a new one.';
      case 'auth/app-not-authorized':
        return 'This Android app is not authorised in Firebase yet.';
      default:
        return 'Something went wrong. Please try again.';
    }
  };

    const sendCode = async () => {
    const digits = phone.replace(/\D/g, '');
    const callingCodeDigits = selectedCountry.dialCode.replace(/\D/g, '');

    if (
  digits.length < 6 ||
  digits.length > 12 ||
  digits.length + callingCodeDigits.length > 15
) {
      setError('Enter a valid phone number for the selected country.');
      return;
    }

    const fullNumber = selectedCountry.dialCode + digits;

    setLoading(true);
    setError('');

    try {
      const result = await signInWithPhoneNumber(
        getAuth(),
        fullNumber
      );

      setConfirmation(result);
      setVerifiedPhone(fullNumber);
      setCode('');
      setScreen('code');
    } catch (err: any) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async () => {
    if (code.trim().length !== 6) {
      setError('Enter the 6-digit verification code.');
      return;
    }

    if (!confirmation) {
      setError('Please request a new verification code.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await confirmation.confirm(code.trim());
      setVerifiedPhone(result.user.phoneNumber || verifiedPhone);
      setScreen('verified');
    } catch (err: any) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const resendCode = async () => {
    setLoading(true);
    setError('');

    try {
      const result = await signInWithPhoneNumber(
        getAuth(),
        verifiedPhone
      );

      setConfirmation(result);
      setCode('');
      setError('A new code has been requested.');
    } catch (err: any) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const goBack = () => {
    setError('');
    if (screen === 'code') {
      setScreen('phone');
    } else {
      setScreen('welcome');
    }
  };

  const PrimaryButton = ({
    title,
    onPress,
    disabled = false,
  }: {
    title: string;
    onPress: () => void;
    disabled?: boolean;
  }) => (
    <TouchableOpacity
      style={[styles.primaryButton, disabled && styles.disabled]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
    >
      {loading ? (
        <ActivityIndicator color="#090B12" />
      ) : (
        <Text style={styles.primaryButtonText}>{title}</Text>
      )}
    </TouchableOpacity>
  );

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="light-content" backgroundColor="#090B12" />

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topBar}>
          <View style={styles.brand}>
            <View style={styles.brandIcon}>
              <Text style={styles.brandIconText}>t.</Text>
            </View>
            <Text style={styles.brandName}>talk more</Text>
          </View>

          {screen !== 'welcome' && screen !== 'verified' && (
            <TouchableOpacity onPress={goBack}>
              <Text style={styles.backText}>← Back</Text>
            </TouchableOpacity>
          )}
        </View>

        {screen === 'welcome' && (
          <View style={styles.welcome}>
            <View style={styles.visual}>
              <View style={styles.orbitOuter} />
              <View style={styles.orbitInner} />
              <View style={styles.visualCore}>
                <Text style={styles.visualLetter}>t.</Text>
              </View>
              <View style={styles.floatOne}>
                <Text style={styles.floatText}>✦</Text>
              </View>
              <View style={styles.floatTwo}>
                <Text style={styles.floatText}>•••</Text>
              </View>
            </View>

            <View>
              <Text style={styles.eyebrow}>
                A DIFFERENT KIND OF CONNECTION
              </Text>
              <Text style={styles.heroTitle}>
                More than{'\n'}
                <Text style={styles.accent}>messaging.</Text>
              </Text>
              <Text style={styles.description}>
                Your conversations, your people,
                your interests. All in one place.
              </Text>
            </View>

            <View style={styles.bottomArea}>
              <PrimaryButton
                title="Get started  →"
                onPress={() => setScreen('phone')}
              />
              <Text style={styles.legal}>
                By continuing, you agree to use TALK MORE
                respectfully and responsibly.
              </Text>
            </View>
          </View>
        )}

        {screen === 'phone' && (
          <View style={styles.form}>
            <View style={styles.stepLabel}>
              <View style={styles.stepDot} />
              <Text style={styles.eyebrow}>01 — YOUR NUMBER</Text>
            </View>

            <Text style={styles.title}>
              Let's get{'\n'}connected.
            </Text>

            <Text style={styles.description}>
              Enter your mobile number. We'll send
              you a code to verify it's yours.
            </Text>

            <Text style={styles.fieldLabel}>PHONE NUMBER</Text>

            <View style={styles.phoneInput}>
              <TouchableOpacity
  style={styles.countrySelector}
  onPress={() => {
    setCountrySearch('');
    setCountryModal(true);
  }}
>
  <Text style={styles.countryCode}>
    {selectedCountry.flag} {selectedCountry.dialCode}⌄
  </Text>
</TouchableOpacity>

<View style={styles.inputDivider} />
              <TextInput
  style={styles.input}
  placeholder="Phone number"
  placeholderTextColor="#686B78"
  keyboardType="phone-pad"
  maxLength={15}
  value={phone}
  onChangeText={value => {
  setPhone(value.replace(/\D/g, ''));
  setError('');
}}
  />
            </View>

            {error !== '' && (
              <Text style={styles.error}>{error}</Text>
            )}

            <PrimaryButton
  title="Send verification code  →"
  onPress={sendCode}
  disabled={
    loading ||
    phone.length < 6 ||
    phone.length + selectedCountry.dialCode.replace(/\D/g, '').length > 15
  }
/>

            <Text style={styles.legal}>
              You may receive an SMS message. Standard
              messaging charges may apply.
            </Text>
          </View>
        )}

        {screen === 'code' && (
          <View style={styles.form}>
            <View style={styles.stepLabel}>
              <View style={styles.stepDot} />
              <Text style={styles.eyebrow}>02 — VERIFICATION</Text>
            </View>

            <Text style={styles.title}>
              Check your{'\n'}messages.
            </Text>

            <Text style={styles.description}>
              Enter the 6-digit code sent to
              {' '}{verifiedPhone}.
            </Text>

            <Text style={styles.fieldLabel}>
              VERIFICATION CODE
            </Text>

            <TextInput
              style={styles.codeInput}
              placeholder="000000"
              placeholderTextColor="#686B78"
              keyboardType="number-pad"
              maxLength={6}
              value={code}
              onChangeText={value => {
                setCode(value.replace(/\D/g, ''));
                setError('');
              }}
            />

            {error !== '' && (
              <Text style={styles.error}>{error}</Text>
            )}

            <PrimaryButton
              title="Verify number  →"
              onPress={verifyCode}
              disabled={loading || code.length !== 6}
            />

            <TouchableOpacity
              style={styles.resend}
              onPress={resendCode}
              disabled={loading}
            >
              <Text style={styles.resendText}>
                Didn't receive a code? Resend
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {screen === 'verified' && (
          <View style={styles.verified}>
            <View style={styles.successCircle}>
              <Text style={styles.successCheck}>✓</Text>
            </View>

            <Text style={styles.eyebrow}>VERIFICATION COMPLETE</Text>

            <Text style={styles.title}>
              You're{'\n'}
              <Text style={styles.accent}>connected.</Text>
            </Text>

            <Text style={styles.description}>
              Your phone number has been verified successfully.
            </Text>

            <View style={styles.verifiedCard}>
              <Text style={styles.fieldLabel}>VERIFIED NUMBER</Text>
              <Text style={styles.verifiedNumber}>
                {verifiedPhone}
              </Text>
              <Text style={styles.verifiedStatus}>
                ✓  Confirmed by Firebase
              </Text>
            </View>

            <Text style={styles.legal}>
              Your TALK MORE account is authenticated.
              Profile creation is our next development stage.
            </Text>
          </View>
        )}
            </ScrollView>

      <Modal
        visible={countryModal}
        animationType="slide"
        transparent
        onRequestClose={() => setCountryModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.countryModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Choose a country</Text>

              <TouchableOpacity
                onPress={() => setCountryModal(false)}
              >
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.searchInput}
              placeholder="Search country or calling code..."
              placeholderTextColor="#777988"
              value={countrySearch}
              onChangeText={setCountrySearch}
              autoCapitalize="none"
            />

            <FlatList
              data={countries.filter(country => {
                const query = countrySearch.trim().toLowerCase();
const dialQuery = query.replace(/\D/g, '');

                return (
                  country.name.toLowerCase().includes(query) ||
                  country.dialCode.replace(/\D/g, '').includes(dialQuery)
                );
              })}
              keyExtractor={(item, index) =>
                `${item.name}-${index}`
              }
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.countryRow}
                  onPress={() => {
                    setSelectedCountry(item);
                    setPhone('');
                    setError('');
                    setCountryModal(false);
                  }}
                >
                  <Text style={styles.countryFlag}>
                    {item.flag}
                  </Text>

                  <Text style={styles.countryName}>
                    {item.name}
                  </Text>

                  <Text style={styles.countryDial}>
                    {item.dialCode}
                  </Text>
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                <Text style={styles.emptyCountries}>
                  No countries found.
                </Text>
              }
            />
          </View>
        </View>
      </Modal>

    </KeyboardAvoidingView>
  );
}
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090B12',
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 26,
    paddingTop: 62,
    paddingBottom: 30,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandIcon: {
    width: 35,
    height: 35,
    borderRadius: 12,
    backgroundColor: '#A69BFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandIconText: {
    color: '#090B12',
    fontSize: 23,
    fontWeight: '900',
  },
  brandName: {
    color: '#F6F5FF',
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.7,
  },
  backText: {
    color: '#B7B3D5',
    fontSize: 14,
  },
  welcome: {
    flex: 1,
    justifyContent: 'space-between',
    paddingTop: 30,
  },
  visual: {
    height: 300,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbitOuter: {
    position: 'absolute',
    width: 255,
    height: 255,
    borderRadius: 130,
    borderWidth: 1,
    borderColor: '#33304C',
  },
  orbitInner: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 100,
    borderWidth: 1,
    borderColor: '#514B78',
  },
  visualCore: {
    width: 112,
    height: 112,
    borderRadius: 34,
    backgroundColor: '#A69BFF',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-8deg' }],
  },
  visualLetter: {
    color: '#090B12',
    fontSize: 67,
    fontWeight: '900',
  },
  floatOne: {
    position: 'absolute',
    top: 42,
    right: 45,
    width: 48,
    height: 48,
    borderRadius: 17,
    backgroundColor: '#24213B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatTwo: {
    position: 'absolute',
    bottom: 42,
    left: 38,
    width: 57,
    height: 48,
    borderRadius: 17,
    backgroundColor: '#24213B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatText: {
    color: '#B8AEFF',
    fontSize: 22,
    fontWeight: '800',
  },
  eyebrow: {
    color: '#A69BFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 19,
  },
  heroTitle: {
    color: '#F7F6FF',
    fontSize: 53,
    lineHeight: 58,
    fontWeight: '900',
    letterSpacing: -2.8,
  },
  accent: {
    color: '#A69BFF',
  },
  description: {
    color: '#A2A2B1',
    fontSize: 15,
    lineHeight: 24,
    marginTop: 17,
    maxWidth: 320,
  },
  bottomArea: {
    paddingTop: 32,
  },
  primaryButton: {
    minHeight: 58,
    backgroundColor: '#A69BFF',
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
  },
  primaryButtonText: {
    color: '#090B12',
    fontSize: 15,
    fontWeight: '900',
  },
  disabled: {
    opacity: 0.45,
  },
  legal: {
    color: '#777988',
    fontSize: 11,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 19,
  },
  form: {
    flex: 1,
    justifyContent: 'center',
    paddingBottom: 35,
  },
  stepLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 22,
  },
  stepDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: '#A69BFF',
    marginRight: 9,
  },
  title: {
    color: '#F7F6FF',
    fontSize: 46,
    lineHeight: 51,
    fontWeight: '900',
    letterSpacing: -2.2,
  },
  fieldLabel: {
    color: '#A2A2B1',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.7,
    marginTop: 38,
    marginBottom: 13,
  },
  phoneInput: {
    minHeight: 65,
    backgroundColor: '#151722',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#303143',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
  },
  countryCode: {
    color: '#F6F5FF',
    fontSize: 15,
    fontWeight: '700',
  },
  inputDivider: {
    width: 1,
    height: 26,
    backgroundColor: '#424354',
    marginHorizontal: 13,
  },
  input: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 17,
    paddingVertical: 12,
  },
  codeInput: {
    backgroundColor: '#151722',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#303143',
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: 12,
    textAlign: 'center',
    padding: 18,
  },
  error: {
    color: '#FF8C9B',
    fontSize: 12,
    marginTop: 12,
  },
  resend: {
    alignItems: 'center',
    marginTop: 24,
  },
  resendText: {
    color: '#B8AEFF',
    fontSize: 13,
    fontWeight: '700',
  },
  verified: {
    flex: 1,
    justifyContent: 'center',
    paddingBottom: 50,
  },
  successCircle: {
    width: 75,
    height: 75,
    borderRadius: 40,
    backgroundColor: '#A69BFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 35,
  },
  successCheck: {
    color: '#090B12',
    fontSize: 39,
    fontWeight: '900',
  },
  verifiedCard: {
    backgroundColor: '#151722',
    borderWidth: 1,
    borderColor: '#303143',
    borderRadius: 17,
    padding: 20,
    marginTop: 32,
  },
  verifiedNumber: {
    color: '#F7F6FF',
    fontSize: 19,
    fontWeight: '800',
  },
  verifiedStatus: {
    color: '#A69BFF',
    fontSize: 12,
    marginTop: 12,
  },
  countrySelector: {
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'flex-end',
  },
  countryModal: {
    height: '78%',
    backgroundColor: '#11131E',
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    padding: 22,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    color: '#F7F6FF',
    fontSize: 20,
    fontWeight: '800',
  },
  modalClose: {
    color: '#A69BFF',
    fontSize: 22,
    padding: 5,
  },
  searchInput: {
    backgroundColor: '#202231',
    borderRadius: 13,
    padding: 15,
    color: '#FFFFFF',
    fontSize: 14,
    marginBottom: 15,
  },
  countryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#282A38',
  },
  countryFlag: {
    fontSize: 23,
    marginRight: 13,
  },
  countryName: {
    flex: 1,
    color: '#F7F6FF',
    fontSize: 14,
  },
  countryDial: {
    color: '#A69BFF',
    fontSize: 14,
    fontWeight: '700',
  },
  emptyCountries: {
    color: '#A2A2B1',
    textAlign: 'center',
    padding: 25,
  },
});
