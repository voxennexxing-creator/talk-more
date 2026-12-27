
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

import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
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

type Tab = 'Home' | 'Chats' | 'Explore' | 'Profile';

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [talkId, setTalkId] = useState('');
  const [loading, setLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<Tab>('Home');

  // CREATE PERMANENT TALK MORE PROFILE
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

      if (result) return result;
    }

    throw new Error('Could not generate a unique Talk ID.');
  };

  // COPY TALK ID
  const handleCopyTalkId = () => {
    if (!talkId) return;

    Clipboard.setString(talkId);

    Alert.alert('Copied!', `${talkId} copied successfully.`);
  };

  // SHARE TALK ID
  const handleShareTalkId = async () => {
    if (!talkId) return;

    try {
      await Share.share({
        message: `Find me on TALK MORE!\n\nMy Talk ID is: ${talkId}`,
      });
    } catch {
      Alert.alert('Unable to share', 'Please try again.');
    }
  };

  // AUTHENTICATION LISTENER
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
          const id = await createTalkMoreProfile(authenticatedUser);
          setTalkId(id);
        } catch (err: any) {
          console.log('Profile error:', err);
          setError(
            err?.message || 'Unable to prepare your account.'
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

      if (!isSuccessResponse(response)) return;

      const idToken = response.data.idToken;

      if (!idToken) {
        throw new Error('Google ID token is missing.');
      }

      const { accessToken } = await GoogleSignin.getTokens();

      if (!accessToken) {
        throw new Error('Google access token is missing.');
      }

      const credential = GoogleAuthProvider.credential(
        idToken,
        accessToken
      );

      await signInWithCredential(getAuth(), credential);
    } catch (err: any) {
      console.log('Sign-in error:', err);
      setError(err?.message || 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  // SIGN OUT
  const handleSignOut = async () => {
    setLoading(true);

    try {
      await GoogleSignin.signOut();
      await signOut(getAuth());
      setActiveTab('Home');
    } catch {
      Alert.alert('Error', 'Unable to sign out.');
    } finally {
      setLoading(false);
    }
  };

  const firstName =
    user?.displayName?.trim()?.split(' ')[0] || 'there';

  // GLASS PANEL
  const GlassPanel = ({
    children,
    style,
  }: {
    children: React.ReactNode;
    style?: any;
  }) => (
    <View style={[styles.glassOuter, style]}>
      <BlurView
        intensity={35}
        tint="dark"
        style={styles.glassBlur}
      >
        <LinearGradient
          colors={[
            'rgba(255,255,255,0.105)',
            'rgba(255,255,255,0.025)',
            'rgba(190,30,65,0.045)',
          ]}
          locations={[0, 0.55, 1]}
          style={styles.glassGradient}
        >
          {children}
        </LinearGradient>
      </BlurView>
    </View>
  );

  // BACKGROUND ATMOSPHERE
  const Background = () => (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={styles.redGlowTop} />
      <View style={styles.redGlowBottom} />
      <View style={styles.redGlowSide} />

      <View style={styles.liquidOrbOne}>
        <LinearGradient
          colors={[
            'rgba(255,120,145,0.45)',
            'rgba(220,35,70,0.14)',
            'rgba(80,10,30,0.02)',
          ]}
          style={styles.orbGradient}
        />
      </View>

      <View style={styles.liquidOrbTwo}>
        <LinearGradient
          colors={[
            'rgba(255,100,130,0.20)',
            'rgba(120,20,45,0.04)',
            'rgba(255,255,255,0.02)',
          ]}
          style={styles.orbGradient}
        />
      </View>
    </View>
  );

  // LOGIN SCREEN
  if (!user) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#08090E" />
        <Background />

        <ScrollView
          contentContainerStyle={styles.loginContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.brandRow}>
            <View style={styles.logo}>
              <Text style={styles.logoText}>t.</Text>
            </View>
            <Text style={styles.brandName}>TALK MORE</Text>
          </View>

          <View style={styles.loginVisual}>
            <View style={styles.loginOrbOuter} />
            <View style={styles.loginOrbMiddle} />
            <View style={styles.loginOrbInner}>
              <LinearGradient
                colors={['#FF879B', '#E83D59', '#74162D']}
                style={styles.loginOrbGradient}
              >
                <Text style={styles.loginOrbText}>t.</Text>
              </LinearGradient>
            </View>
          </View>

          <Text style={styles.loginEyebrow}>
            CONNECTION, REIMAGINED
          </Text>

          <Text style={styles.loginTitle}>
            More than
            {'\n'}
            <Text style={styles.crimson}>messaging.</Text>
          </Text>

          <Text style={styles.loginDescription}>
            Your people. Your conversations.
            {'\n'}Your world, all in one place.
          </Text>

          <GlassPanel style={styles.loginCard}>
            <Text style={styles.loginCardTitle}>
              Enter your world.
            </Text>

            <Text style={styles.mutedText}>
              One account opens every connection.
            </Text>

            <TouchableOpacity
              style={styles.signInButton}
              onPress={handleGoogleSignIn}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.signInText}>
                  G   Continue with Google     →
                </Text>
              )}
            </TouchableOpacity>

            {error !== '' && (
              <Text style={styles.errorText}>{error}</Text>
            )}
          </GlassPanel>
        </ScrollView>
      </View>
    );
  }

  // MAIN DASHBOARD
  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#08090E" />
      <Background />

      <ScrollView
        contentContainerStyle={styles.dashboardContent}
        showsVerticalScrollIndicator={false}
      >
        {/* HEADER */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.logoSmall}>
              <Text style={styles.logoTextSmall}>t.</Text>
            </View>

            <View>
              <Text style={styles.brandName}>TALK MORE</Text>
              <Text style={styles.brandSubtitle}>
                YOUR SOCIAL UNIVERSE
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.notificationButton}
            onPress={() =>
              Alert.alert(
                'Notifications',
                'Your notification centre is coming soon.'
              )
            }
          >
            <Text style={styles.notificationIcon}>♧</Text>
            <View style={styles.notificationDot} />
          </TouchableOpacity>
        </View>

        {/* GREETING */}
        <View style={styles.greetingSection}>
          <Text style={styles.greetingSmall}>
            YOUR WORLD, YOUR PEOPLE
          </Text>

          <Text style={styles.greetingTitle}>
            Hello, {firstName}.
          </Text>

          <Text style={styles.greetingSubtitle}>
            Every connection starts somewhere.
          </Text>
        </View>

        {/* FEATURED LIQUID GLASS PANEL */}
        <GlassPanel style={styles.featuredCard}>
          <View style={styles.featuredContent}>
            <View style={styles.featuredTop}>
              <View>
                <Text style={styles.featuredEyebrow}>
                  THE ART OF CONNECTION
                </Text>

                <Text style={styles.featuredTitle}>
                  Stay close.
                  {'\n'}
                  <Text style={styles.crimson}>
                    Talk more.
                  </Text>
                </Text>
              </View>

              <View style={styles.featuredSymbol}>
                <Text style={styles.featuredSymbolText}>✦</Text>
              </View>
            </View>

            <Text style={styles.featuredDescription}>
              A space for conversations, communities
              and unforgettable moments.
            </Text>

            <View style={styles.featuredBottom}>
              <View style={styles.onlinePill}>
                <View style={styles.onlineDot} />
                <Text style={styles.onlineText}>YOUR SPACE</Text>
              </View>

              <Text style={styles.featuredDecoration}>01 / 04</Text>
            </View>
          </View>
        </GlassPanel>

        {/* SEARCH AREA */}
        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Find your people</Text>
          <Text style={styles.sectionCaption}>DISCOVER</Text>
        </View>

        <TouchableOpacity
          style={styles.searchGlass}
          activeOpacity={0.85}
          onPress={() =>
            Alert.alert(
              'Find people',
              'Talk ID search will be connected in our next development step.'
            )
          }
        >
          <Text style={styles.searchIcon}>⌕</Text>
          <Text style={styles.searchPlaceholder}>
            Search with a Talk ID...
          </Text>
          <Text style={styles.searchArrow}>↗</Text>
        </TouchableOpacity>

        {/* YOUR TALK ID */}
        <GlassPanel style={styles.identityCard}>
          <View style={styles.identityHeader}>
            <View>
              <Text style={styles.identityEyebrow}>
                YOUR DIGITAL IDENTITY
              </Text>
              <Text style={styles.identityTitle}>Your Talk ID</Text>
            </View>

            <View style={styles.identityIcon}>
              <Text style={styles.identityIconText}>✧</Text>
            </View>
          </View>

          {profileLoading ? (
            <ActivityIndicator color="#FF8292" />
          ) : (
            <View style={styles.identityBottom}>
              <Text style={styles.identityNumber}>
                {talkId || 'Preparing...'}
              </Text>

              <View style={styles.identityActions}>
                <TouchableOpacity
                  style={styles.identityButton}
                  onPress={handleCopyTalkId}
                >
                  <Text style={styles.identityButtonText}>
                    COPY
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.identityShare}
                  onPress={handleShareTalkId}
                >
                  <Text style={styles.identityShareText}>
                    SHARE ↗
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </GlassPanel>

        {/* MAIN FEATURES */}
        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Your universe</Text>
          <Text style={styles.sectionCaption}>EXPLORE</Text>
        </View>

        <View style={styles.featureGrid}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setActiveTab('Chats')}
          >
            <GlassPanel style={styles.featureCard}>
              <View style={styles.featureIcon}>
                <Text style={styles.featureIconText}>◌</Text>
              </View>
              <Text style={styles.featureTitle}>Messages</Text>
              <Text style={styles.featureDescription}>
                Conversations that matter.
              </Text>
              <Text style={styles.featureArrow}>↗</Text>
            </GlassPanel>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setActiveTab('Explore')}
          >
            <GlassPanel style={styles.featureCard}>
              <View style={styles.featureIcon}>
                <Text style={styles.featureIconText}>◎</Text>
              </View>
              <Text style={styles.featureTitle}>Communities</Text>
              <Text style={styles.featureDescription}>
                Find your kind of people.
              </Text>
              <Text style={styles.featureArrow}>↗</Text>
            </GlassPanel>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() =>
              Alert.alert('Updates', 'Updates are coming soon.')
            }
          >
            <GlassPanel style={styles.featureCard}>
              <View style={styles.featureIcon}>
                <Text style={styles.featureIconText}>◉</Text>
              </View>
              <Text style={styles.featureTitle}>Updates</Text>
              <Text style={styles.featureDescription}>
                Moments from your world.
              </Text>
              <Text style={styles.featureArrow}>↗</Text>
            </GlassPanel>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() =>
              Alert.alert('Games', 'Your games space is coming soon.')
            }
          >
            <GlassPanel style={styles.featureCard}>
              <View style={styles.featureIcon}>
                <Text style={styles.featureIconText}>✧</Text>
              </View>
              <Text style={styles.featureTitle}>Games</Text>
              <Text style={styles.featureDescription}>
                Make every moment fun.
              </Text>
              <Text style={styles.featureArrow}>↗</Text>
            </GlassPanel>
          </TouchableOpacity>
        </View>

        {/* PROFILE PREVIEW */}
        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Your account</Text>
        </View>

        <GlassPanel style={styles.accountCard}>
          <View style={styles.accountAvatar}>
            <Text style={styles.accountAvatarText}>
              {(user.displayName || user.email || 'T')
                .charAt(0)
                .toUpperCase()}
            </Text>
          </View>

          <View style={styles.accountInfo}>
            <Text style={styles.accountName}>
              {user.displayName || 'TALK MORE User'}
            </Text>
            <Text style={styles.accountEmail}>
              {user.email || ''}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.accountArrow}
            onPress={() => setActiveTab('Profile')}
          >
            <Text style={styles.accountArrowText}>→</Text>
          </TouchableOpacity>
        </GlassPanel>

        <Text style={styles.footer}>
          TALK MORE · CONNECTION WITHOUT LIMITS
        </Text>
      </ScrollView>

      {/* FLOATING GLASS NAVIGATION */}
      <View style={styles.navigationWrapper}>
        <BlurView
          intensity={65}
          tint="dark"
          style={styles.navigation}
        >
          {([
            ['Home', '⌂'],
            ['Chats', '◌'],
            ['Explore', '◎'],
            ['Profile', '◉'],
          ] as [Tab, string][]).map(([tab, symbol]) => {
            const selected = activeTab === tab;

            return (
              <TouchableOpacity
                key={tab}
                style={[
                  styles.navItem,
                  selected && styles.navItemActive,
                ]}
                onPress={() => {
                  setActiveTab(tab);

                  if (tab === 'Home') return;

                  if (tab === 'Chats') {
                    Alert.alert(
                      'Messages',
                      'The messaging experience is our next build.'
                    );
                  } else if (tab === 'Explore') {
                    Alert.alert(
                      'Explore',
                      'Communities and discovery are coming next.'
                    );
                  } else if (tab === 'Profile') {
                    Alert.alert(
                      'Your account',
                      `Name: ${user.displayName || 'TALK MORE User'}\nEmail: ${user.email || ''}\nTalk ID: ${talkId}\n\nYou can sign out from here.`,
                      [
                        { text: 'Close', style: 'cancel' },
                        { text: 'Sign out', onPress: handleSignOut },
                      ]
                    );
                  }
                }}
              >
                <Text
                  style={[
                    styles.navSymbol,
                    selected && styles.navSymbolActive,
                  ]}
                >
                  {symbol}
                </Text>

                <Text
                  style={[
                    styles.navLabel,
                    selected && styles.navLabelActive,
                  ]}
                >
                  {tab}
                </Text>
              </TouchableOpacity>
            );
          })}
        </BlurView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#08090E',
  },

  // BACKGROUND

  redGlowTop: {
    position: 'absolute',
    width: 330,
    height: 330,
    borderRadius: 180,
    backgroundColor: 'rgba(190,25,60,0.15)',
    top: -190,
    right: -130,
  },

  redGlowBottom: {
    position: 'absolute',
    width: 300,
    height: 300,
    borderRadius: 160,
    backgroundColor: 'rgba(180,20,55,0.12)',
    bottom: 20,
    left: -210,
  },

  redGlowSide: {
    position: 'absolute',
    width: 180,
    height: 400,
    borderRadius: 100,
    backgroundColor: 'rgba(110,15,40,0.08)',
    right: -150,
    top: 350,
  },

  liquidOrbOne: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 120,
    top: 240,
    right: -160,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,150,170,0.12)',
  },

  liquidOrbTwo: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 90,
    bottom: 190,
    left: -120,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,150,170,0.10)',
  },

  orbGradient: {
    flex: 1,
    borderRadius: 150,
  },

  // LOGIN

  loginContent: {
    flexGrow: 1,
    paddingHorizontal: 27,
    paddingTop: 60,
    paddingBottom: 35,
    justifyContent: 'center',
  },

  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  logo: {
    width: 46,
    height: 46,
    borderRadius: 17,
    backgroundColor: '#E83D59',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FF9BA8',
  },

  logoText: {
    color: '#FFFFFF',
    fontSize: 29,
    fontWeight: '900',
  },

  brandName: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.5,
  },

  loginVisual: {
    height: 270,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 25,
  },

  loginOrbOuter: {
    position: 'absolute',
    width: 245,
    height: 245,
    borderRadius: 130,
    borderWidth: 1,
    borderColor: 'rgba(255,120,145,0.18)',
  },

  loginOrbMiddle: {
    position: 'absolute',
    width: 195,
    height: 195,
    borderRadius: 110,
    borderWidth: 1,
    borderColor: 'rgba(255,150,170,0.23)',
  },

  loginOrbInner: {
    width: 130,
    height: 130,
    borderRadius: 48,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255,210,220,0.7)',
    elevation: 25,
    shadowColor: '#FF405F',
    shadowOpacity: 0.7,
    shadowRadius: 30,
    transform: [{ rotate: '-8deg' }],
  },

  loginOrbGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  loginOrbText: {
    color: '#FFFFFF',
    fontSize: 78,
    fontWeight: '900',
  },

  loginEyebrow: {
    color: '#FF8292',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 2,
    marginTop: 10,
  },

  loginTitle: {
    color: '#FFFFFF',
    fontSize: 52,
    fontWeight: '900',
    letterSpacing: -2.5,
    lineHeight: 58,
    marginTop: 16,
  },

  crimson: {
    color: '#FF647C',
  },

  loginDescription: {
    color: '#A5A3B1',
    fontSize: 14,
    lineHeight: 23,
    marginTop: 15,
  },

  glassOuter: {
    overflow: 'hidden',
    borderRadius: 25,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.045)',
  },

  glassBlur: {
    overflow: 'hidden',
  },

  glassGradient: {
    padding: 19,
    borderRadius: 25,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.13)',
  },

  loginCard: {
    marginTop: 35,
  },

  loginCardTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
  },

  mutedText: {
    color: '#9999A8',
    fontSize: 12,
    marginTop: 7,
    marginBottom: 22,
  },

  signInButton: {
    height: 57,
    borderRadius: 17,
    backgroundColor: '#D93654',
    borderWidth: 1,
    borderColor: '#FF8292',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 10,
    shadowColor: '#FF405F',
    shadowOpacity: 0.3,
    shadowRadius: 15,
  },

  signInText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },

  errorText: {
    color: '#FF8797',
    fontSize: 12,
    marginTop: 13,
    textAlign: 'center',
  },

  // DASHBOARD

  dashboardContent: {
    paddingHorizontal: 21,
    paddingTop: 55,
    paddingBottom: 125,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  logoSmall: {
    width: 40,
    height: 40,
    borderRadius: 15,
    backgroundColor: '#D93654',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FF9BA8',
  },

  logoTextSmall: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '900',
  },

  brandSubtitle: {
    color: '#777986',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginTop: 4,
  },

  notificationButton: {
    width: 45,
    height: 45,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.075)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.17)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  notificationIcon: {
    color: '#FFFFFF',
    fontSize: 25,
  },

  notificationDot: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: '#FF526F',
    top: 9,
    right: 10,
  },

  greetingSection: {
    marginTop: 39,
  },

  greetingSmall: {
    color: '#FF8292',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 2,
  },

  greetingTitle: {
    color: '#FFFFFF',
    fontSize: 36,
    fontWeight: '900',
    letterSpacing: -1.5,
    marginTop: 10,
  },

  greetingSubtitle: {
    color: '#A5A3B1',
    fontSize: 13,
    marginTop: 7,
  },

  // FEATURED CARD

  featuredCard: {
    marginTop: 29,
    borderRadius: 29,
    borderColor: 'rgba(255,130,150,0.28)',
  },

  featuredContent: {
    padding: 21,
    minHeight: 225,
    justifyContent: 'space-between',
  },

  featuredTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },

  featuredEyebrow: {
    color: '#FF9BA8',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.8,
  },

  featuredTitle: {
    color: '#FFFFFF',
    fontSize: 35,
    fontWeight: '900',
    letterSpacing: -1.7,
    lineHeight: 40,
    marginTop: 13,
  },

  featuredSymbol: {
    width: 47,
    height: 47,
    borderRadius: 18,
    backgroundColor: 'rgba(240,68,94,0.19)',
    borderWidth: 1,
    borderColor: 'rgba(255,150,170,0.32)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  featuredSymbolText: {
    color: '#FF9BA8',
    fontSize: 25,
  },

  featuredDescription: {
    color: '#B3AFBD',
    fontSize: 12,
    lineHeight: 20,
    maxWidth: 265,
    marginTop: 15,
  },

  featuredBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 20,
  },

  onlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(255,255,255,0.065)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.11)',
  },

  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 5,
    backgroundColor: '#FF647C',
  },

  onlineText: {
    color: '#FFB0BC',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1,
  },

  featuredDecoration: {
    color: '#777986',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },

  // SECTION HEADINGS

  sectionHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 34,
    marginBottom: 15,
  },

  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.4,
  },

  sectionCaption: {
    color: '#FF8292',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1.4,
  },

  // SEARCH

  searchGlass: {
    minHeight: 59,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.065)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },

  searchIcon: {
    color: '#FF8292',
    fontSize: 29,
    marginRight: 12,
  },

  searchPlaceholder: {
    color: '#92919F',
    fontSize: 12,
    flex: 1,
  },

  searchArrow: {
    color: '#FF8292',
    fontSize: 19,
  },

  // IDENTITY

  identityCard: {
    marginTop: 19,
    borderColor: 'rgba(255,120,145,0.24)',
  },

  identityHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  identityEyebrow: {
    color: '#FF8292',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1.6,
  },

  identityTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '900',
    marginTop: 7,
  },

  identityIcon: {
    width: 39,
    height: 39,
    borderRadius: 15,
    backgroundColor: 'rgba(240,68,94,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,150,170,0.27)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  identityIconText: {
    color: '#FF9BA8',
    fontSize: 24,
  },

  identityBottom: {
    marginTop: 19,
  },

  identityNumber: {
    color: '#FF8292',
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: 1.3,
  },

  identityActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 17,
  },

  identityButton: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,130,146,0.3)',
    alignItems: 'center',
  },

  identityButtonText: {
    color: '#FF9BA8',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },

  identityShare: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 13,
    backgroundColor: '#D93654',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FF8292',
  },

  identityShareText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },

  // FEATURES

  featureGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },

  featureCard: {
    width: 158,
    minHeight: 158,
    padding: 15,
    justifyContent: 'space-between',
    borderRadius: 22,
  },

  featureIcon: {
    width: 39,
    height: 39,
    borderRadius: 14,
    backgroundColor: 'rgba(230,50,80,0.17)',
    borderWidth: 1,
    borderColor: 'rgba(255,140,160,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  featureIconText: {
    color: '#FF8292',
    fontSize: 24,
  },

  featureTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    marginTop: 15,
  },

  featureDescription: {
    color: '#92919F',
    fontSize: 10,
    lineHeight: 15,
    marginTop: 5,
  },

  featureArrow: {
    color: '#FF8292',
    fontSize: 16,
    textAlign: 'right',
    marginTop: 5,
  },

  // ACCOUNT

  accountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 20,
  },

  accountAvatar: {
    width: 46,
    height: 46,
    borderRadius: 17,
    backgroundColor: '#C92D4B',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  accountAvatarText: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '900',
  },

  accountInfo: {
    flex: 1,
  },

  accountName: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },

  accountEmail: {
    color: '#9999A8',
    fontSize: 10,
    marginTop: 5,
  },

  accountArrow: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  accountArrowText: {
    color: '#FF8292',
    fontSize: 19,
  },

  footer: {
    color: '#555663',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1.4,
    textAlign: 'center',
    marginTop: 35,
  },

  // FLOATING NAVIGATION

  navigationWrapper: {
    position: 'absolute',
    bottom: 18,
    left: 20,
    right: 20,
    borderRadius: 25,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.19)',
    backgroundColor: 'rgba(25,15,23,0.55)',
    elevation: 20,
    shadowColor: '#FF405F',
    shadowOpacity: 0.16,
    shadowRadius: 20,
  },

  navigation: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 5,
  },

  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 17,
    gap: 4,
  },

  navItemActive: {
    backgroundColor: 'rgba(220,50,80,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,130,150,0.19)',
  },

  navSymbol: {
    color: '#8B8997',
    fontSize: 21,
  },

  navSymbolActive: {
    color: '#FF8292',
  },

  navLabel: {
    color: '#898795',
    fontSize: 9,
    fontWeight: '700',
  },

  navLabelActive: {
    color: '#FF9BA8',
  },
});
