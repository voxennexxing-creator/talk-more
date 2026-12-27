
import React, { useEffect, useState } from 'react';

import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  ScrollView,
  ActivityIndicator,
  Share,
  Alert,
} from 'react-native';

import Clipboard from '@react-native-clipboard/clipboard';

import {
  getAuth,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithCredential,
  signOut,
} from '@react-native-firebase/auth';

import {
  getFirestore,
  doc,
  getDoc,
  runTransaction,
} from '@react-native-firebase/firestore';

import {
  GoogleSignin,
  isSuccessResponse,
} from '@react-native-google-signin/google-signin';

GoogleSignin.configure({
  webClientId:
    '955387108426-k9jafld40mklesmqi845ceum0j4pt10n.apps.googleusercontent.com',
});

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [talkId, setTalkId] = useState('');
  const [loading, setLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [error, setError] = useState('');

  // CREATE PROFILE AND PERMANENT TALK ID
  const createTalkMoreProfile = async (firebaseUser: any) => {
    const db = getFirestore();
    const userRef = doc(db, 'users', firebaseUser.uid);

    const existingProfile = await getDoc(userRef);

    if (existingProfile.exists()) {
      const existingTalkId = existingProfile.data()?.talkId;

      if (typeof existingTalkId === 'string') {
        return existingTalkId;
      }

      throw new Error('Your existing profile has no valid Talk ID.');
    }

    for (let attempt = 0; attempt < 10; attempt++) {
      const number = Math.floor(
        10000000 + Math.random() * 90000000
      );

      const newTalkId = `TM-${number}`;
      const talkIdRef = doc(db, 'talkIds', newTalkId);

      const result = await runTransaction(
        db,
        async transaction => {
          const profile = await transaction.get(userRef);

          if (profile.exists()) {
            return profile.data()?.talkId || null;
          }

          const reservation = await transaction.get(talkIdRef);

          if (reservation.exists()) {
            return null;
          }

          transaction.set(talkIdRef, {
            uid: firebaseUser.uid,
          });

          transaction.set(userRef, {
            uid: firebaseUser.uid,
            talkId: newTalkId,
            displayName: firebaseUser.displayName || '',
            email: firebaseUser.email || '',
            photoURL: firebaseUser.photoURL || '',
            createdAt: new Date().toISOString(),
          });

          return newTalkId;
        }
      );

      if (result) {
        return result;
      }
    }

    throw new Error(
      'Could not generate a unique Talk ID. Please try again.'
    );
  };

  // COPY TALK ID
  const handleCopyTalkId = () => {
    if (!talkId) return;

    Clipboard.setString(talkId);

    Alert.alert(
      'Talk ID copied',
      `${talkId} has been copied to your clipboard.`
    );
  };

  // SHARE TALK ID
  const handleShareTalkId = async () => {
    if (!talkId) return;

    try {
      await Share.share({
        message:
          `Find me on TALK MORE!\n\nMy Talk ID is: ${talkId}`,
      });
    } catch (err) {
      Alert.alert(
        'Unable to share',
        'Please try again.'
      );
    }
  };

  // WATCH AUTHENTICATION AND CREATE PROFILE
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      getAuth(),
      async authenticatedUser => {
        setUser(authenticatedUser);
        setTalkId('');

        if (!authenticatedUser) {
          setProfileLoading(false);
          return;
        }

        setProfileLoading(true);
        setError('');

        try {
          const id = await createTalkMoreProfile(
            authenticatedUser
          );

          setTalkId(id);
        } catch (err: any) {
          console.log('Profile creation error:', err);

          setError(
            err?.message ||
            'Unable to create your TALK MORE profile.'
          );
        } finally {
          setProfileLoading(false);
        }
      }
    );

    return unsubscribe;
  }, []);

  // GOOGLE SIGN-IN
  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError('');

    try {
      await GoogleSignin.hasPlayServices({
        showPlayServicesUpdateDialog: true,
      });

      const response = await GoogleSignin.signIn();

      if (!isSuccessResponse(response)) {
        return;
      }

      const idToken = response.data.idToken;

      if (!idToken) {
        throw new Error('Google did not return an ID token.');
      }

      const { accessToken } = await GoogleSignin.getTokens();

      if (!accessToken) {
        throw new Error('Google access token is missing.');
      }

      const googleCredential =
        GoogleAuthProvider.credential(
          idToken,
          accessToken
        );

      await signInWithCredential(
        getAuth(),
        googleCredential
      );
    } catch (err: any) {
      console.log('Google sign-in error:', err);

      if (
        err?.code ===
        'auth/account-exists-with-different-credential'
      ) {
        setError(
          'This email is already connected to another sign-in method.'
        );
      } else if (
        err?.code === 'auth/network-request-failed'
      ) {
        setError(
          'Network error. Check your internet connection and try again.'
        );
      } else {
        setError(
          err?.message ||
          'Unable to sign in with Google. Please try again.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  // SIGN OUT
  const handleSignOut = async () => {
    setLoading(true);
    setError('');

    try {
      await GoogleSignin.signOut();
      await signOut(getAuth());
    } catch (err: any) {
      setError('Unable to sign out. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="#080A10"
      />

      <View style={styles.glowTop} />
      <View style={styles.glowBottom} />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <View style={styles.brand}>
            <View style={styles.brandIcon}>
              <Text style={styles.brandIconText}>t.</Text>
            </View>

            <Text style={styles.brandName}>TALK MORE</Text>
          </View>

          <View style={styles.onlineIndicator}>
            <View style={styles.onlineDot} />
            <Text style={styles.onlineText}>SOCIAL</Text>
          </View>
        </View>

        {!user ? (
          <View style={styles.welcome}>
            <View style={styles.visual}>
              <View style={styles.orbitOuter} />
              <View style={styles.orbitMiddle} />
              <View style={styles.orbitInner} />

              <View style={styles.visualCore}>
                <Text style={styles.visualLetter}>t.</Text>
              </View>

              <View style={styles.floatOne}>
                <Text style={styles.floatSymbol}>✦</Text>
              </View>

              <View style={styles.floatTwo}>
                <Text style={styles.floatMessage}>•••</Text>
              </View>

              <View style={styles.floatThree}>
                <Text style={styles.floatSymbol}>♡</Text>
              </View>
            </View>

            <View style={styles.hero}>
              <Text style={styles.eyebrow}>
                A DIFFERENT KIND OF CONNECTION
              </Text>

              <Text style={styles.heroTitle}>
                More than
                {'\n'}
                <Text style={styles.accent}>messaging.</Text>
              </Text>

              <Text style={styles.description}>
                Your conversations, your people,
                your interests. All in one place.
              </Text>
            </View>

            <View style={styles.glassCard}>
              <View style={styles.cardTop}>
                <View>
                  <Text style={styles.cardTitle}>
                    Welcome to TALK MORE
                  </Text>

                  <Text style={styles.cardDescription}>
                    One account. More ways to connect.
                  </Text>
                </View>

                <View style={styles.cardDecoration}>
                  <Text style={styles.cardDecorationText}>✦</Text>
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.googleButton,
                  loading && styles.disabled,
                ]}
                onPress={handleGoogleSignIn}
                disabled={loading}
                activeOpacity={0.8}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <View style={styles.googleIcon}>
                      <Text style={styles.googleG}>G</Text>
                    </View>

                    <Text style={styles.googleButtonText}>
                      Continue with Google
                    </Text>

                    <Text style={styles.googleArrow}>→</Text>
                  </>
                )}
              </TouchableOpacity>

              {error !== '' && (
                <Text style={styles.error}>{error}</Text>
              )}

              <Text style={styles.legal}>
                By continuing, you agree to use TALK MORE
                respectfully and responsibly.
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.accountScreen}>
            <View style={styles.successCircle}>
              <Text style={styles.successCheck}>✓</Text>
            </View>

            <Text style={styles.eyebrow}>
              GOOGLE AUTHENTICATION COMPLETE
            </Text>

            <Text style={styles.accountTitle}>
              You're
              {'\n'}
              <Text style={styles.accent}>connected.</Text>
            </Text>

            <Text style={styles.description}>
              Your TALK MORE account is being prepared.
            </Text>

            <View style={styles.profileCard}>
              <Text style={styles.profileLabel}>
                YOUR GOOGLE ACCOUNT
              </Text>

              <View style={styles.profileRow}>
                <View style={styles.profileAvatar}>
                  <Text style={styles.profileInitial}>
                    {(user.displayName || user.email || 'T')
                      .charAt(0)
                      .toUpperCase()}
                  </Text>
                </View>

                <View style={styles.profileInfo}>
                  <Text style={styles.profileName}>
                    {user.displayName || 'TALK MORE User'}
                  </Text>

                  <Text style={styles.profileEmail}>
                    {user.email || 'No email available'}
                  </Text>
                </View>
              </View>

              <View style={styles.divider} />

              <Text style={styles.accountStatus}>
                ✓ Firebase account authenticated
              </Text>
            </View>

            <View style={styles.nextCard}>
              <Text style={styles.nextTitle}>
                YOUR TALK ID
              </Text>

              {profileLoading ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator color="#FF8292" />

                  <Text style={styles.nextDescription}>
                    Creating your TALK MORE profile...
                  </Text>
                </View>
              ) : talkId ? (
                <>
                  <Text style={styles.talkId}>
                    {talkId}
                  </Text>

                  <Text style={styles.nextDescription}>
                    Your permanent TALK MORE identity.
                    Share this ID so people can find you.
                  </Text>

                  <View style={styles.talkIdActions}>
                    <TouchableOpacity
                      style={styles.copyButton}
                      onPress={handleCopyTalkId}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.copyButtonText}>
                        COPY ID
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.shareButton}
                      onPress={handleShareTalkId}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.shareButtonText}>
                        SHARE ID
                      </Text>
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <Text style={styles.nextDescription}>
                  {error || 'Preparing your Talk ID. Please wait.'}
                </Text>
              )}
            </View>

            <TouchableOpacity
              style={styles.signOutButton}
              onPress={handleSignOut}
              disabled={loading || profileLoading}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator color="#FF8292" />
              ) : (
                <Text style={styles.signOutText}>
                  Sign out
                </Text>
              )}
            </TouchableOpacity>

            {error !== '' && (
              <Text style={styles.error}>{error}</Text>
            )}
          </View>
        )}

        <Text style={styles.footer}>
          TALK MORE · MORE THAN MESSAGING
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#080A10',
    overflow: 'hidden',
  },

  scroll: {
    flexGrow: 1,
    paddingHorizontal: 25,
    paddingTop: 55,
    paddingBottom: 25,
  },

  glowTop: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 150,
    backgroundColor: 'rgba(190,30,65,0.12)',
    top: -120,
    right: -110,
  },

  glowBottom: {
    position: 'absolute',
    width: 250,
    height: 250,
    borderRadius: 130,
    backgroundColor: 'rgba(240,68,94,0.09)',
    bottom: -100,
    left: -120,
  },

  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },

  brandIcon: {
    width: 39,
    height: 39,
    borderRadius: 14,
    backgroundColor: '#E83D59',
    borderWidth: 1,
    borderColor: '#FF9BA8',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 12,
    shadowColor: '#F0445E',
    shadowOpacity: 0.4,
    shadowRadius: 15,
  },

  brandIconText: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '900',
  },

  brandName: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 1.1,
  },

  onlineIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.055)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },

  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 4,
    backgroundColor: '#FF647C',
  },

  onlineText: {
    color: '#FF9BA8',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },

  welcome: {
    flex: 1,
    paddingTop: 20,
  },

  visual: {
    height: 280,
    alignItems: 'center',
    justifyContent: 'center',
  },

  orbitOuter: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 140,
    borderWidth: 1,
    borderColor: 'rgba(255,100,125,0.16)',
    backgroundColor: 'rgba(240,68,94,0.025)',
  },

  orbitMiddle: {
    position: 'absolute',
    width: 215,
    height: 215,
    borderRadius: 115,
    borderWidth: 1,
    borderColor: 'rgba(255,130,146,0.22)',
  },

  orbitInner: {
    position: 'absolute',
    width: 165,
    height: 165,
    borderRadius: 90,
    borderWidth: 1,
    borderColor: 'rgba(255,180,190,0.28)',
    backgroundColor: 'rgba(255,255,255,0.025)',
  },

  visualCore: {
    width: 115,
    height: 115,
    borderRadius: 37,
    backgroundColor: '#E83D59',
    borderWidth: 1.5,
    borderColor: '#FFB0BA',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-8deg' }],
    elevation: 20,
    shadowColor: '#F0445E',
    shadowOpacity: 0.55,
    shadowRadius: 25,
  },

  visualLetter: {
    color: '#FFFFFF',
    fontSize: 70,
    fontWeight: '900',
  },

  floatOne: {
    position: 'absolute',
    top: 30,
    right: 45,
    width: 48,
    height: 48,
    borderRadius: 18,
    backgroundColor: 'rgba(255,100,125,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,180,190,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  floatTwo: {
    position: 'absolute',
    bottom: 28,
    left: 35,
    width: 58,
    height: 48,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  floatThree: {
    position: 'absolute',
    bottom: 55,
    right: 37,
    width: 42,
    height: 42,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.13)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  floatSymbol: {
    color: '#FF8292',
    fontSize: 22,
    fontWeight: '800',
  },

  floatMessage: {
    color: '#FF8292',
    fontSize: 19,
    fontWeight: '900',
  },

  hero: {
    marginTop: 4,
  },

  eyebrow: {
    color: '#FF8292',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.8,
    marginBottom: 17,
  },

  heroTitle: {
    color: '#FFFFFF',
    fontSize: 51,
    lineHeight: 57,
    fontWeight: '900',
    letterSpacing: -2.8,
  },

  accent: {
    color: '#FF647C',
  },

  description: {
    color: '#AAA9B6',
    fontSize: 14,
    lineHeight: 23,
    marginTop: 15,
    maxWidth: 310,
  },

  glassCard: {
    marginTop: 30,
    padding: 20,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.055)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    elevation: 9,
    shadowColor: '#F0445E',
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
  },

  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 22,
  },

  cardTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },

  cardDescription: {
    color: '#AAA9B6',
    fontSize: 11,
    marginTop: 6,
  },

  cardDecoration: {
    width: 35,
    height: 35,
    borderRadius: 13,
    backgroundColor: 'rgba(240,68,94,0.17)',
    borderWidth: 1,
    borderColor: 'rgba(255,130,146,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  cardDecorationText: {
    color: '#FF8292',
    fontSize: 19,
  },

  googleButton: {
    minHeight: 58,
    borderRadius: 17,
    backgroundColor: '#E83D59',
    borderWidth: 1,
    borderColor: '#FF8797',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    elevation: 10,
    shadowColor: '#F0445E',
    shadowOpacity: 0.3,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 5 },
  },

  googleIcon: {
    width: 29,
    height: 29,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },

  googleG: {
    color: '#4285F4',
    fontSize: 19,
    fontWeight: '900',
  },

  googleButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },

  googleArrow: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    marginLeft: 10,
  },

  disabled: {
    opacity: 0.55,
  },

  error: {
    color: '#FF8797',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 13,
    textAlign: 'center',
  },

  legal: {
    color: '#777986',
    fontSize: 10,
    lineHeight: 17,
    textAlign: 'center',
    marginTop: 17,
  },

  accountScreen: {
    flex: 1,
    justifyContent: 'center',
    paddingTop: 65,
    paddingBottom: 35,
  },

  successCircle: {
    width: 76,
    height: 76,
    borderRadius: 40,
    backgroundColor: '#E83D59',
    borderWidth: 1,
    borderColor: '#FF9BA8',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 30,
    elevation: 15,
    shadowColor: '#F0445E',
    shadowOpacity: 0.4,
    shadowRadius: 18,
  },

  successCheck: {
    color: '#FFFFFF',
    fontSize: 39,
    fontWeight: '900',
  },

  accountTitle: {
    color: '#FFFFFF',
    fontSize: 48,
    lineHeight: 54,
    fontWeight: '900',
    letterSpacing: -2.3,
  },

  profileCard: {
    backgroundColor: 'rgba(255,255,255,0.055)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: 22,
    padding: 20,
    marginTop: 30,
    elevation: 8,
  },

  profileLabel: {
    color: '#FF8292',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.5,
    marginBottom: 19,
  },

  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  profileAvatar: {
    width: 49,
    height: 49,
    borderRadius: 18,
    backgroundColor: '#E83D59',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 13,
  },

  profileInitial: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
  },

  profileInfo: {
    flex: 1,
  },

  profileName: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },

  profileEmail: {
    color: '#AAA9B6',
    fontSize: 11,
    marginTop: 5,
  },

  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    marginVertical: 18,
  },

  accountStatus: {
    color: '#FF8292',
    fontSize: 11,
    fontWeight: '700',
  },

  nextCard: {
    marginTop: 18,
    padding: 19,
    borderRadius: 19,
    backgroundColor: 'rgba(240,68,94,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255,130,146,0.2)',
  },

  nextTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
  },

  nextDescription: {
    color: '#AAA9B6',
    fontSize: 12,
    lineHeight: 20,
    marginTop: 8,
  },

  talkId: {
    color: '#FF8292',
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: 1.5,
    marginTop: 13,
  },

  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
  },

  talkIdActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },

  copyButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255,130,146,0.13)',
    borderWidth: 1,
    borderColor: 'rgba(255,130,146,0.3)',
    alignItems: 'center',
  },

  copyButtonText: {
    color: '#FF8292',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
  },

  shareButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#E83D59',
    borderWidth: 1,
    borderColor: '#FF8797',
    alignItems: 'center',
  },

  shareButtonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
  },

  signOutButton: {
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,130,146,0.35)',
    backgroundColor: 'rgba(255,255,255,0.045)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 25,
  },

  signOutText: {
    color: '#FF8292',
    fontSize: 14,
    fontWeight: '800',
  },

  footer: {
    color: '#555663',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.5,
    textAlign: 'center',
    marginTop: 28,
  },
});
