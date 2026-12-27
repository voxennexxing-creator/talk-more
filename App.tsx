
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
  TextInput,
  Modal,
  Keyboard,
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
type Overlay = 'none' | 'menu' | 'profile' | 'notice';

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [talkId, setTalkId] = useState('');
  const [loading, setLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<Tab>('Home');

  const [overlay, setOverlay] = useState<Overlay>('none');
  const [searchText, setSearchText] = useState('');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');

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

  // CUSTOM NOTICE

  const showNotice = (title: string, message: string) => {
    setNoticeTitle(title);
    setNoticeMessage(message);
    setOverlay('notice');
  };

  // COPY TALK ID

  const handleCopyTalkId = () => {
    if (!talkId) return;

    Clipboard.setString(talkId);
    showNotice('Copied successfully', `${talkId} is now on your clipboard.`);
  };

  // SHARE TALK ID

  const handleShareTalkId = async () => {
    if (!talkId) return;

    try {
      await Share.share({
        message: `Find me on TALK MORE!\n\nMy Talk ID is: ${talkId}`,
      });
    } catch {
      showNotice('Unable to share', 'Please try again.');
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
      setOverlay('none');
    } catch {
      showNotice('Sign out failed', 'Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // SEARCH ACTION

  const handleSearch = () => {
    Keyboard.dismiss();

    if (!searchText.trim()) {
      showNotice('Find your people', 'Enter a Talk ID to search for someone.');
      return;
    }

    showNotice(
      'Talk ID search',
      'The search interface is ready for the next development step. We will connect it to Firebase so you can find people by their Talk ID.'
    );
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

  // BACKGROUND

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

            <View>
              <Text style={styles.brandName}>TALK MORE</Text>
              <Text style={styles.brandSubtitle}>
                YOUR SOCIAL UNIVERSE
              </Text>
            </View>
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
            {'\n'}
            Your world, all in one place.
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
        keyboardShouldPersistTaps="handled"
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
            style={styles.menuButton}
            activeOpacity={0.75}
            onPress={() => setOverlay('menu')}
          >
            <Text style={styles.menuDots}>•••</Text>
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
            Your conversations belong here.
          </Text>
        </View>

        {/* MESSAGES DASHBOARD */}

        <View style={styles.messagesHeading}>
          <View>
            <Text style={styles.messagesTitle}>Messages</Text>
            <Text style={styles.messagesSubtitle}>
              Your conversations, all in one place.
            </Text>
          </View>

          <TouchableOpacity
            style={styles.newChatButton}
            activeOpacity={0.8}
            onPress={() =>
              showNotice(
                'Start a conversation',
                'Talk ID search and new conversations will be connected to Firebase in our next development step.'
              )
            }
          >
            <Text style={styles.newChatPlus}>+</Text>
          </TouchableOpacity>
        </View>

        {/* SEARCH */}

        <View style={styles.searchGlass}>
          <Text style={styles.searchIcon}>⌕</Text>

          <TextInput
            style={styles.searchInput}
            placeholder="Search with a Talk ID..."
            placeholderTextColor="#92919F"
            value={searchText}
            onChangeText={setSearchText}
            onSubmitEditing={handleSearch}
            returnKeyType="search"
            autoCapitalize="characters"
          />

          <TouchableOpacity onPress={handleSearch}>
            <Text style={styles.searchArrow}>↗</Text>
          </TouchableOpacity>
        </View>

        {/* EMPTY CHAT STATE */}

        <View style={styles.emptyChatArea}>
          <View style={styles.emptyOrbOuter}>
            <View style={styles.emptyOrbMiddle}>
              <LinearGradient
                colors={[
                  'rgba(255,100,130,0.24)',
                  'rgba(100,10,35,0.08)',
                ]}
                style={styles.emptyOrbInner}
              >
                <Text style={styles.emptyChatIcon}>◌</Text>
              </LinearGradient>
            </View>
          </View>

          <Text style={styles.emptyChatTitle}>
            Your conversations start here.
          </Text>

          <Text style={styles.emptyChatDescription}>
            Find someone using their Talk ID and start a conversation.
            Your chats will appear here.
          </Text>

          <TouchableOpacity
            style={styles.findPeopleButton}
            activeOpacity={0.8}
            onPress={() =>
              showNotice(
                'Find your people',
                'We will connect Talk ID discovery and contact requests here next.'
              )
            }
          >
            <Text style={styles.findPeopleText}>
              FIND PEOPLE  →
            </Text>
          </TouchableOpacity>
        </View>

        {/* TALK ID STRIP */}

        <GlassPanel style={styles.identityStrip}>
          <View style={styles.identityStripInfo}>
            <Text style={styles.identityEyebrow}>
              YOUR TALK MORE ID
            </Text>

            {profileLoading ? (
              <ActivityIndicator
                color="#FF8292"
                style={{ alignSelf: 'flex-start', marginTop: 7 }}
              />
            ) : (
              <Text style={styles.identityNumber}>
                {talkId || 'Preparing...'}
              </Text>
            )}
          </View>

          <TouchableOpacity
            style={styles.copySmallButton}
            onPress={handleCopyTalkId}
          >
            <Text style={styles.copySmallText}>COPY ID</Text>
          </TouchableOpacity>
        </GlassPanel>

        <Text style={styles.footer}>
          TALK MORE · CONNECTION WITHOUT LIMITS
        </Text>
      </ScrollView>

      {/* BOTTOM NAVIGATION */}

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
            const selected =
              activeTab === tab ||
              (activeTab === 'Chats' && tab === 'Home');

            return (
              <TouchableOpacity
                key={tab}
                style={[
                  styles.navItem,
                  selected && styles.navItemActive,
                ]}
                onPress={() => {
                  if (tab === 'Home' || tab === 'Chats') {
                    setActiveTab(tab);
                    return;
                  }

                  if (tab === 'Explore') {
                    setActiveTab('Explore');
                    setOverlay('menu');
                    return;
                  }

                  if (tab === 'Profile') {
                    setActiveTab('Profile');
                    setOverlay('profile');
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

      {/* CUSTOM LIQUID GLASS OVERLAYS */}

      <Modal
        visible={overlay !== 'none'}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setOverlay('none')}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={styles.modalDismiss}
            activeOpacity={1}
            onPress={() => setOverlay('none')}
          />

          {overlay === 'menu' && (
            <View style={styles.menuPosition}>
              <GlassPanel style={styles.menuPanel}>
                <View style={styles.modalHeader}>
                  <View>
                    <Text style={styles.modalEyebrow}>
                      TALK MORE
                    </Text>
                    <Text style={styles.modalTitle}>
                      Your universe
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={styles.closeButton}
                    onPress={() => setOverlay('none')}
                  >
                    <Text style={styles.closeButtonText}>×</Text>
                  </TouchableOpacity>
                </View>

                {[
                  ['◌', 'Messages', 'Your personal conversations'],
                  ['◎', 'Communities', 'Discover people and groups'],
                  ['◉', 'Updates', 'See what your people share'],
                  ['✧', 'Games', 'Play with your friends'],
                ].map(([icon, title, description]) => (
                  <TouchableOpacity
                    key={title}
                    style={styles.menuRow}
                    onPress={() => {
                      setOverlay('none');

                      showNotice(
                        title,
                        `${title} will be developed as part of the TALK MORE experience.`
                      );
                    }}
                  >
                    <View style={styles.menuIcon}>
                      <Text style={styles.menuIconText}>{icon}</Text>
                    </View>

                    <View style={styles.menuTextArea}>
                      <Text style={styles.menuItemTitle}>
                        {title}
                      </Text>
                      <Text style={styles.menuItemDescription}>
                        {description}
                      </Text>
                    </View>

                    <Text style={styles.menuArrow}>›</Text>
                  </TouchableOpacity>
                ))}

                <TouchableOpacity
                  style={styles.menuProfileButton}
                  onPress={() => setOverlay('profile')}
                >
                  <Text style={styles.menuProfileText}>
                    VIEW MY ACCOUNT  →
                  </Text>
                </TouchableOpacity>
              </GlassPanel>
            </View>
          )}

          {overlay === 'profile' && (
            <View style={styles.centerModal}>
              <GlassPanel style={styles.profilePanel}>
                <View style={styles.modalHeader}>
                  <View>
                    <Text style={styles.modalEyebrow}>
                      YOUR DIGITAL IDENTITY
                    </Text>
                    <Text style={styles.modalTitle}>
                      Your account
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={styles.closeButton}
                    onPress={() => setOverlay('none')}
                  >
                    <Text style={styles.closeButtonText}>×</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.profileAvatar}>
                  <Text style={styles.profileAvatarText}>
                    {(user.displayName || user.email || 'T')
                      .charAt(0)
                      .toUpperCase()}
                  </Text>
                </View>

                <Text style={styles.profileName}>
                  {user.displayName || 'TALK MORE User'}
                </Text>

                <Text style={styles.profileEmail}>
                  {user.email || ''}
                </Text>

                <View style={styles.profileIdBox}>
                  <Text style={styles.identityEyebrow}>
                    YOUR PERMANENT TALK ID
                  </Text>

                  <Text style={styles.profileTalkId}>
                    {talkId || 'Preparing...'}
                  </Text>

                  <View style={styles.profileIdActions}>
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

                <TouchableOpacity
                  style={styles.signOutButton}
                  onPress={handleSignOut}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color="#FF9BA8" />
                  ) : (
                    <Text style={styles.signOutText}>
                      SIGN OUT
                    </Text>
                  )}
                </TouchableOpacity>
              </GlassPanel>
            </View>
          )}

          {overlay === 'notice' && (
            <View style={styles.centerModal}>
              <GlassPanel style={styles.noticePanel}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalEyebrow}>
                    TALK MORE
                  </Text>

                  <TouchableOpacity
                    style={styles.closeButton}
                    onPress={() => setOverlay('none')}
                  >
                    <Text style={styles.closeButtonText}>×</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.noticeSymbol}>
                  <Text style={styles.noticeSymbolText}>✧</Text>
                </View>

                <Text style={styles.noticeTitle}>
                  {noticeTitle}
                </Text>

                <Text style={styles.noticeDescription}>
                  {noticeMessage}
                </Text>

                <TouchableOpacity
                  style={styles.noticeButton}
                  onPress={() => setOverlay('none')}
                >
                  <Text style={styles.noticeButtonText}>
                    GOT IT
                  </Text>
                </TouchableOpacity>
              </GlassPanel>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}

// STYLES

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#08090E',
  },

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

  brandSubtitle: {
    color: '#777986',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginTop: 4,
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

  menuButton: {
    width: 48,
    height: 48,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.075)',
    borderWidth: 1,
    borderColor: 'rgba(255,140,160,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  menuDots: {
    color: '#FF8292',
    fontSize: 23,
    fontWeight: '900',
    letterSpacing: 2,
    marginTop: -9,
  },

  greetingSection: {
    marginTop: 36,
  },

  greetingSmall: {
    color: '#FF8292',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 2,
  },

  greetingTitle: {
    color: '#FFFFFF',
    fontSize: 35,
    fontWeight: '900',
    letterSpacing: -1.5,
    marginTop: 10,
  },

  greetingSubtitle: {
    color: '#A5A3B1',
    fontSize: 13,
    marginTop: 7,
  },

  messagesHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 39,
    marginBottom: 19,
  },

  messagesTitle: {
    color: '#FFFFFF',
    fontSize: 29,
    fontWeight: '900',
    letterSpacing: -1,
  },

  messagesSubtitle: {
    color: '#9693A0',
    fontSize: 11,
    marginTop: 5,
  },

  newChatButton: {
    width: 46,
    height: 46,
    borderRadius: 17,
    backgroundColor: '#D93654',
    borderWidth: 1,
    borderColor: '#FF8292',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#FF405F',
    shadowOpacity: 0.25,
    shadowRadius: 12,
  },

  newChatPlus: {
    color: '#FFFFFF',
    fontSize: 27,
    fontWeight: '400',
    marginTop: -2,
  },

  searchGlass: {
    minHeight: 57,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.065)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
  },

  searchIcon: {
    color: '#FF8292',
    fontSize: 28,
    marginRight: 10,
  },

  searchInput: {
    color: '#FFFFFF',
    fontSize: 12,
    flex: 1,
    paddingVertical: 13,
  },

  searchArrow: {
    color: '#FF8292',
    fontSize: 19,
    paddingHorizontal: 5,
  },

  emptyChatArea: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 48,
    paddingBottom: 43,
  },

  emptyOrbOuter: {
    width: 154,
    height: 154,
    borderRadius: 80,
    borderWidth: 1,
    borderColor: 'rgba(255,130,150,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.025)',
  },

  emptyOrbMiddle: {
    width: 120,
    height: 120,
    borderRadius: 65,
    borderWidth: 1,
    borderColor: 'rgba(255,160,180,0.25)',
    padding: 9,
  },

  emptyOrbInner: {
    flex: 1,
    borderRadius: 55,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,180,195,0.35)',
  },

  emptyChatIcon: {
    color: '#FF9BA8',
    fontSize: 42,
  },

  emptyChatTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: 27,
  },

  emptyChatDescription: {
    color: '#9995A2',
    fontSize: 12,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 10,
    maxWidth: 270,
  },

  findPeopleButton: {
    marginTop: 23,
    paddingHorizontal: 23,
    paddingVertical: 14,
    borderRadius: 15,
    backgroundColor: '#D93654',
    borderWidth: 1,
    borderColor: '#FF8292',
    alignItems: 'center',
    justifyContent: 'center',
  },

  findPeopleText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.2,
  },

  identityStrip: {
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
    borderColor: 'rgba(255,120,145,0.25)',
  },

  identityStripInfo: {
    flex: 1,
  },

  identityEyebrow: {
    color: '#FF8292',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1.5,
  },

  identityNumber: {
    color: '#FF8292',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 1,
    marginTop: 7,
  },

  copySmallButton: {
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,130,146,0.35)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },

  copySmallText: {
    color: '#FF9BA8',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },

  footer: {
    color: '#555663',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1.4,
    textAlign: 'center',
    marginTop: 32,
  },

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
    paddingHorizontal: 8,
  },

  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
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
    fontSize: 9,
    fontWeight: '800',
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.78)',
    justifyContent: 'center',
    paddingHorizontal: 19,
  },

  modalDismiss: {
    ...StyleSheet.absoluteFillObject,
  },

  menuPosition: {
    alignItems: 'flex-end',
  },

  centerModal: {
    justifyContent: 'center',
  },

  menuPanel: {
    width: '100%',
    borderRadius: 27,
    borderColor: 'rgba(255,130,150,0.35)',
  },

  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },

  modalEyebrow: {
    color: '#FF8292',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1.7,
  },

  modalTitle: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '900',
    marginTop: 7,
  },

  closeButton: {
    width: 35,
    height: 35,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  closeButtonText: {
    color: '#FF9BA8',
    fontSize: 24,
    lineHeight: 27,
  },

  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.07)',
  },

  menuIcon: {
    width: 43,
    height: 43,
    borderRadius: 15,
    backgroundColor: 'rgba(230,50,80,0.17)',
    borderWidth: 1,
    borderColor: 'rgba(255,140,160,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  menuIconText: {
    color: '#FF8292',
    fontSize: 22,
  },

  menuTextArea: {
    flex: 1,
    marginLeft: 13,
  },

  menuItemTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },

  menuItemDescription: {
    color: '#9995A2',
    fontSize: 10,
    marginTop: 5,
  },

  menuArrow: {
    color: '#FF8292',
    fontSize: 24,
    marginLeft: 8,
  },

  menuProfileButton: {
    marginTop: 17,
    paddingVertical: 15,
    borderRadius: 14,
    backgroundColor: 'rgba(220,50,80,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,130,150,0.25)',
    alignItems: 'center',
  },

  menuProfileText: {
    color: '#FF9BA8',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.3,
  },

  profilePanel: {
    width: '100%',
    borderRadius: 27,
    borderColor: 'rgba(255,130,150,0.35)',
  },

  profileAvatar: {
    width: 75,
    height: 75,
    borderRadius: 27,
    backgroundColor: '#B92B49',
    borderWidth: 2,
    borderColor: 'rgba(255,180,195,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginTop: 5,
  },

  profileAvatarText: {
    color: '#FFFFFF',
    fontSize: 34,
    fontWeight: '900',
  },

  profileName: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: 13,
  },

  profileEmail: {
    color: '#9995A2',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 5,
  },

  profileIdBox: {
    marginTop: 23,
    padding: 15,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,130,150,0.2)',
  },

  profileTalkId: {
    color: '#FF8292',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 1,
    marginTop: 10,
  },

  profileIdActions: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 15,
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

  signOutButton: {
    height: 49,
    borderRadius: 15,
    backgroundColor: 'rgba(210,45,75,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,100,130,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 19,
  },

  signOutText: {
    color: '#FF9BA8',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.3,
  },

  noticePanel: {
    width: '100%',
    borderRadius: 27,
    borderColor: 'rgba(255,130,150,0.35)',
  },

  noticeSymbol: {
    width: 58,
    height: 58,
    borderRadius: 20,
    backgroundColor: 'rgba(230,50,80,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,140,160,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginTop: 5,
  },

  noticeSymbolText: {
    color: '#FF9BA8',
    fontSize: 30,
  },

  noticeTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: 20,
  },

  noticeDescription: {
    color: '#AAA3AF',
    fontSize: 12,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 12,
  },

  noticeButton: {
    marginTop: 23,
    paddingVertical: 15,
    borderRadius: 14,
    backgroundColor: '#D93654',
    borderWidth: 1,
    borderColor: '#FF8292',
    alignItems: 'center',
  },

  noticeButtonText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.3,
  },
});
