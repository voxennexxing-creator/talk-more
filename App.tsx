
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  TouchableOpacity,
} from 'react-native';

export default function App() {
  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <Text style={styles.logo}>talk more.</Text>

      <Text style={styles.tagline}>
        More than messaging.
      </Text>

      <View style={styles.hero}>
        <Text style={styles.welcome}>
          Your world.{'\n'}Your people.
        </Text>

        <Text style={styles.description}>
          Connect, play, discover and share
          your world with people who matter.
        </Text>
      </View>

      <TouchableOpacity style={styles.button}>
        <Text style={styles.buttonText}>
          Get started
        </Text>
      </TouchableOpacity>

      <Text style={styles.footer}>
        A new way to connect.
      </Text>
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
  welcome: {
    color: '#FFFFFF',
    fontSize: 48,
    fontWeight: '800',
    letterSpacing: -2,
    lineHeight: 55,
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
});
