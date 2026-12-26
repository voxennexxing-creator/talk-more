
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  TouchableOpacity,
  TextInput,
} from 'react-native';

export default function App() {
  const [screen, setScreen] = useState('welcome');
  const [phone, setPhone] = useState('');

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      {screen === 'welcome' ? (
        <>
          <Text style={styles.logo}>talk more.</Text>
          <Text style={styles.tagline}>
            More than messaging.
          </Text>

          <View style={styles.hero}>
            <Text style={styles.heading}>
              Your world.{'\n'}Your people.
            </Text>
            <Text style={styles.description}>
              Connect, play, discover and share
              your world with people who matter.
            </Text>
          </View>

          <TouchableOpacity
            style={styles.button}
            onPress={() => setScreen('register')}
          >
            <Text style={styles.buttonText}>
              Get started
            </Text>
          </TouchableOpacity>

          <Text style={styles.footer}>
            A new way to connect.
          </Text>
        </>
      ) : (
        <>
          <TouchableOpacity
            onPress={() => setScreen('welcome')}
          >
            <Text style={styles.back}>← Back</Text>
          </TouchableOpacity>

          <View style={styles.registration}>
            <Text style={styles.heading}>
              Let's get{'\n'}you connected.
            </Text>

            <Text style={styles.description}>
              Enter your phone number to create
              your TALK MORE account.
            </Text>

            <Text style={styles.label}>
              PHONE NUMBER
            </Text>

            <TextInput
              style={styles.input}
              placeholder="+234 800 000 0000"
              placeholderTextColor="#777780"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
            />

            <TouchableOpacity
              style={[
                styles.button,
                phone.trim().length < 7 && styles.disabled
              ]}
              disabled={phone.trim().length < 7}
              onPress={() => setScreen('next')}
            >
              <Text style={styles.buttonText}>
                Continue
              </Text>
            </TouchableOpacity>

            <Text style={styles.note}>
              We'll explain phone verification
              before sending any code.
            </Text>
          </View>
        </>
      )}

      {screen === 'next' && (
        <View style={styles.overlay}>
          <Text style={styles.heading}>
            You're on your way!
          </Text>
          <Text style={styles.description}>
            Phone number: {phone}{'\n\n'}
            Our next step is setting up secure
            phone verification.
          </Text>
          <TouchableOpacity
            style={styles.button}
            onPress={() => setScreen('register')}
          >
            <Text style={styles.buttonText}>
              Go back
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#09090D',
    paddingHorizontal: 28,
    paddingTop: 90,
    paddingBottom: 35,
  },
  logo: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -1.5,
  },
  tagline: {
    color: '#85858F',
    fontSize: 13,
    marginTop: 5,
  },
  hero: {
    flex: 1,
    justifyContent: 'center',
  },
  heading: {
    color: '#FFFFFF',
    fontSize: 43,
    fontWeight: '800',
    letterSpacing: -2,
    lineHeight: 52,
  },
  description: {
    color: '#A0A0AA',
    fontSize: 16,
    lineHeight: 25,
    marginTop: 20,
  },
  button: {
    backgroundColor: '#FFFFFF',
    padding: 19,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 30,
  },
  buttonText: {
    color: '#09090D',
    fontSize: 16,
    fontWeight: '700',
  },
  footer: {
    color: '#666670',
    textAlign: 'center',
    marginTop: 22,
    fontSize: 12,
  },
  back: {
    color: '#FFFFFF',
    fontSize: 17,
  },
  registration: {
    flex: 1,
    justifyContent: 'center',
  },
  label: {
    color: '#A0A0AA',
    fontSize: 12,
    marginTop: 35,
    marginBottom: 12,
    letterSpacing: 1,
  },
  input: {
    backgroundColor: '#191920',
    borderRadius: 14,
    padding: 18,
    color: '#FFFFFF',
    fontSize: 17,
    borderWidth: 1,
    borderColor: '#33333D',
  },
  disabled: {
    opacity: 0.4,
  },
  note: {
    color: '#777780',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 20,
  },
  overlay: {
    flex: 1,
    justifyContent: 'center',
  },
});
