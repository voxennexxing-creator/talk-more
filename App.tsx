
import React, { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, TextInput, StyleSheet,
  StatusBar, ScrollView, FlatList, ActivityIndicator,
  KeyboardAvoidingView, Platform, Keyboard, Modal,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Clipboard from '@react-native-clipboard/clipboard';

import {
  getAuth, onAuthStateChanged, GoogleAuthProvider,
  signInWithCredential, signOut,
} from '@react-native-firebase/auth';

import {
  getFirestore, doc, getDoc, runTransaction,
  setDoc, collection, query, where, onSnapshot,
  addDoc, updateDoc, serverTimestamp, arrayUnion,
} from '@react-native-firebase/firestore';

import {
  GoogleSignin, isSuccessResponse,
} from '@react-native-google-signin/google-signin';

GoogleSignin.configure({
  webClientId:
    '955387108426-k9jafld40mklesmqi845ceum0j4pt10n.apps.googleusercontent.com',
});

type Profile = {
  uid: string;
  talkId: string;
  displayName: string;
  photoURL?: string;
};

type Chat = {
  id: string;
  memberUids: string[];
  lastMessage?: string;
  lastMessageAt?: any;
  otherUser?: Profile;
};

type Message = {
  id: string;
  senderId: string;
  text: string;
  createdAt?: any;
  readBy?: string[];
};

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [talkId, setTalkId] = useState('');
  const [loading, setLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [error, setError] = useState('');

  const [chats, setChats] = useState<Chat[]>([]);
  const [selectedChat, setSelectedChat] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);

  const [searchText, setSearchText] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResult, setSearchResult] = useState<Profile | null>(null);
  const [searchError, setSearchError] = useState('');

  const [menuVisible, setMenuVisible] = useState(false);
  const [profileVisible, setProfileVisible] = useState(false);

  const db = getFirestore();

  // CREATE OR LOAD USER PROFILE

  const createTalkMoreProfile = async (firebaseUser: any) => {
    const userRef = doc(db, 'users', firebaseUser.uid);
    const existing = await getDoc(userRef);

    let id = '';

    if (existing.exists()) {
      id = existing.data()?.talkId;
      if (typeof id !== 'string') {
        throw new Error('Your account has no valid Talk ID.');
      }
    } else {
      for (let attempt = 0; attempt < 10; attempt++) {
        const number = Math.floor(
          10000000 + Math.random() * 90000000
        );
        const newId = `TM-${number}`;
        const idRef = doc(db, 'talkIds', newId);

        const result = await runTransaction(db, async transaction => {
          const profile = await transaction.get(userRef);
          if (profile.exists()) return profile.data()?.talkId || null;

          const reservation = await transaction.get(idRef);
          if (reservation.exists()) return null;

          transaction.set(idRef, { uid: firebaseUser.uid });

          transaction.set(userRef, {
            uid: firebaseUser.uid,
            talkId: newId,
            displayName: firebaseUser.displayName || '',
            email: firebaseUser.email || '',
            photoURL: firebaseUser.photoURL || '',
            createdAt: new Date().toISOString(),
          });

          return newId;
        });

        if (result) {
          id = result;
          break;
        }
      }
    }

    if (!id) throw new Error('Could not generate a Talk ID.');

    // LIMITED PUBLIC PROFILE: NEVER PUBLISH EMAIL

    await setDoc(doc(db, 'publicProfiles', firebaseUser.uid), {
      uid: firebaseUser.uid,
      talkId: id,
      displayName: firebaseUser.displayName || 'TALK MORE User',
      photoURL: firebaseUser.photoURL || '',
    });

    return id;
  };

  // AUTHENTICATION

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      getAuth(),
      async authenticatedUser => {
        setUser(authenticatedUser);
        setTalkId('');
        setChats([]);
        setSelectedChat(null);

        if (!authenticatedUser) {
          setProfileLoading(false);
          return;
        }

        setProfileLoading(true);
        setError('');

        try {
          const id = await createTalkMoreProfile(authenticatedUser);
          setTalkId(id);
        } catch (e: any) {
          console.log('Profile error:', e);
          setError(e?.message || 'Unable to prepare your account.');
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
      if (!idToken) throw new Error('Google ID token is missing.');

      const { accessToken } = await GoogleSignin.getTokens();
      if (!accessToken) throw new Error('Google access token is missing.');

      const credential = GoogleAuthProvider.credential(
        idToken,
        accessToken
      );

      await signInWithCredential(getAuth(), credential);
    } catch (e: any) {
      console.log('Sign-in error:', e);
      setError(e?.message || 'Unable to sign in.');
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
      setProfileVisible(false);
      setMenuVisible(false);
    } catch (e) {
      console.log('Sign-out error:', e);
    } finally {
      setLoading(false);
    }
  };

  // SEARCH BY TALK ID

  const handleSearch = async () => {
    Keyboard.dismiss();
    setSearchResult(null);
    setSearchError('');

    const id = searchText.trim().toUpperCase();

    if (!/^TM-\d{8}$/.test(id)) {
      setSearchError('Enter a valid Talk ID, for example TM-12345678.');
      return;
    }

    if (id === talkId) {
      setSearchError("That's your own Talk ID.");
      return;
    }

    setSearchLoading(true);

    try {
      const registry = await getDoc(doc(db, 'talkIds', id));

      if (!registry.exists()) {
        setSearchError('We could not find that Talk ID.');
        return;
      }

      const targetUid = registry.data()?.uid;
      if (!targetUid || targetUid === user.uid) {
        setSearchError('This Talk ID is unavailable.');
        return;
      }

      const publicProfile = await getDoc(
        doc(db, 'publicProfiles', targetUid)
      );

      if (!publicProfile.exists()) {
        setSearchError('This person has not updated their TALK MORE app yet.');
        return;
      }

      setSearchResult(publicProfile.data() as Profile);
    } catch (e: any) {
      console.log('Search error:', e);
      setSearchError('Search failed. Please check your connection.');
    } finally {
      setSearchLoading(false);
    }
  };

  // CREATE OR OPEN CONVERSATION

  const openConversation = async (person: Profile) => {
    if (!user || person.uid === user.uid) return;

    setSearchLoading(true);

    try {
      const members = [user.uid, person.uid].sort();
      const conversationId = members.join('__');
      const conversationRef = doc(
        db, 'conversations', conversationId
      );

      const existing = await getDoc(conversationRef);

      if (!existing.exists()) {
        await setDoc(conversationRef, {
          memberUids: members,
          memberTalkIds: members.map(uid =>
            uid === user.uid ? talkId : person.talkId
          ),
          lastMessage: '',
          lastMessageAt: serverTimestamp(),
          lastSenderId: user.uid,
          createdAt: serverTimestamp(),
        });
      }

      setSelectedChat({
        id: conversationId,
        memberUids: members,
        otherUser: person,
      });

      setSearchResult(null);
      setSearchText('');
      setSearchError('');
      Keyboard.dismiss();
    } catch (e: any) {
      console.log('Open conversation error:', e);
      setSearchError(
        'Could not open this conversation. Please try again.'
      );
    } finally {
      setSearchLoading(false);
    }
  };

  // LIVE CONVERSATION LIST

  useEffect(() => {
    if (!user?.uid) return;

    const conversationsQuery = query(
      collection(db, 'conversations'),
      where('memberUids', 'array-contains', user.uid)
    );

    const unsubscribe = onSnapshot(
      conversationsQuery,
      async snapshot => {
        try {
          const results = await Promise.all(
            snapshot.docs.map(async item => {
              const data = item.data();
              const otherUid = data.memberUids.find(
                (uid: string) => uid !== user.uid
              );

              let otherUser: Profile | undefined;

              if (otherUid) {
                const profileDoc = await getDoc(
                  doc(db, 'publicProfiles', otherUid)
                );

                if (profileDoc.exists()) {
                  otherUser = profileDoc.data() as Profile;
                }
              }

              return {
                id: item.id,
                ...data,
                otherUser,
              } as Chat;
            })
          );

          results.sort((a, b) => {
            const aTime = a.lastMessageAt?.toMillis?.() || 0;
            const bTime = b.lastMessageAt?.toMillis?.() || 0;
            return bTime - aTime;
          });

          setChats(results);
        } catch (e) {
          console.log('Conversation list error:', e);
        }
      },
      e => console.log('Conversation listener error:', e)
    );

    return unsubscribe;
  }, [user?.uid]);

  // LIVE MESSAGES

  useEffect(() => {
    if (!selectedChat || !user?.uid) return;

    const messagesRef = collection(
      db, 'conversations', selectedChat.id, 'messages'
    );

    const unsubscribe = onSnapshot(
      messagesRef,
      snapshot => {
        const loaded = snapshot.docs.map(item => ({
          id: item.id,
          ...item.data(),
        })) as Message[];

        loaded.sort((a, b) => {
          const aTime = a.createdAt?.toMillis?.() || 0;
          const bTime = b.createdAt?.toMillis?.() || 0;
          return aTime - bTime;
        });

        setMessages(loaded);

        // MARK RECEIVED MESSAGES AS READ

        loaded.forEach(message => {
          if (
            message.senderId !== user.uid &&
            !(message.readBy || []).includes(user.uid)
          ) {
            updateDoc(
              doc(
                db,
                'conversations',
                selectedChat.id,
                'messages',
                message.id
              ),
              { readBy: arrayUnion(user.uid) }
            ).catch(e => console.log('Read receipt error:', e));
          }
        });
      },
      e => console.log('Message listener error:', e)
    );

    return unsubscribe;
  }, [selectedChat?.id, user?.uid]);

  // SEND MESSAGE

  const sendMessage = async () => {
    const text = messageText.trim();

    if (!text || !selectedChat || !user || sending) return;

    if (text.length > 4000) {
      return;
    }

    setSending(true);
    setMessageText('');

    try {
      await addDoc(
        collection(
          db, 'conversations', selectedChat.id, 'messages'
        ),
        {
          senderId: user.uid,
          text,
          type: 'text',
          readBy: [user.uid],
          createdAt: serverTimestamp(),
        }
      );

      await updateDoc(
        doc(db, 'conversations', selectedChat.id),
        {
          lastMessage: text,
          lastMessageAt: serverTimestamp(),
          lastSenderId: user.uid,
        }
      );
    } catch (e: any) {
      console.log('Send message error:', e);
      setMessageText(text);
      setError('Message could not be sent. Please try again.');
    } finally {
      setSending(false);
    }
  };

  // COPY TALK ID

  const copyTalkId = () => {
    if (!talkId) return;
    Clipboard.setString(talkId);
    setError('Talk ID copied.');
  };

  const firstName =
    user?.displayName?.trim()?.split(' ')[0] || 'there';

  // BACKGROUND

  const Background = () => (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={styles.glowTop} />
      <View style={styles.glowBottom} />
      <View style={styles.orbOne} />
      <View style={styles.orbTwo} />
    </View>
  );

  // LOGIN SCREEN

  if (!user) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" />
        <Background />

        <View style={styles.loginContent}>
          <View style={styles.brandRow}>
            <View style={styles.logo}>
              <Text style={styles.logoText}>t.</Text>
            </View>
            <View>
              <Text style={styles.brand}>TALK MORE</Text>
              <Text style={styles.brandSub}>YOUR SOCIAL UNIVERSE</Text>
            </View>
          </View>

          <View style={styles.loginHero}>
            <LinearGradient
              colors={['#FF9BAE', '#E83D59', '#74162D']}
              style={styles.heroOrb}
            >
              <Text style={styles.heroText}>t.</Text>
            </LinearGradient>
          </View>

          <Text style={styles.eyebrow}>CONNECTION, REIMAGINED</Text>
          <Text style={styles.loginTitle}>
            More than{'\n'}
            <Text style={styles.crimson}>messaging.</Text>
          </Text>

          <Text style={styles.subtitle}>
            Your people. Your conversations.{'\n'}
            Your world, all in one place.
          </Text>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={handleGoogleSignIn}
            disabled={loading}
          >
            {loading
              ? <ActivityIndicator color="#FFF" />
              : <Text style={styles.primaryText}>G   CONTINUE WITH GOOGLE  →</Text>}
          </TouchableOpacity>

          {!!error && <Text style={styles.error}>{error}</Text>}
        </View>
      </View>
    );
  }

  // CHAT SCREEN

  if (selectedChat) {
    const person = selectedChat.otherUser;
    const personName = person?.displayName || 'TALK MORE User';

    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" />
        <Background />

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={10}
        >
          <View style={styles.chatHeader}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => {
                setSelectedChat(null);
                setMessages([]);
                setError('');
              }}
            >
              <Text style={styles.backText}>‹</Text>
            </TouchableOpacity>

            <View style={styles.avatarSmall}>
              <Text style={styles.avatarLetter}>
                {personName.charAt(0).toUpperCase()}
              </Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.chatName}>{personName}</Text>
              <Text style={styles.chatId}>
                {person?.talkId || 'TALK MORE'}
              </Text>
            </View>

            <View style={styles.onlineDot} />
          </View>

          <FlatList
            data={messages}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.messageList}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.chatEmpty}>
                <Text style={styles.chatEmptySymbol}>◌</Text>
                <Text style={styles.chatEmptyTitle}>
                  A new connection.
                </Text>
                <Text style={styles.chatEmptyText}>
                  Send the first message and start talking.
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const mine = item.senderId === user.uid;
              const read = (item.readBy || []).some(
                uid => uid !== user.uid
              );

              return (
                <View style={[
                  styles.messageRow,
                  mine ? styles.myMessageRow : styles.theirMessageRow,
                ]}>
                  <View style={[
                    styles.messageBubble,
                    mine ? styles.myBubble : styles.theirBubble,
                  ]}>
                    <Text style={styles.messageText}>{item.text}</Text>
                    <View style={styles.messageMeta}>
                      <Text style={styles.messageTime}>
                        {item.createdAt?.toDate
                          ? item.createdAt.toDate().toLocaleTimeString(
                              [], { hour: '2-digit', minute: '2-digit' }
                            )
                          : ' '}
                      </Text>
                      {mine && (
                        <Text style={styles.readMark}>
                          {read ? '✓✓' : '✓'}
                        </Text>
                      )}
                    </View>
                  </View>
                </View>
              );
            }}
          />

          {!!error && (
            <Text style={styles.error}>{error}</Text>
          )}

          <View style={styles.composer}>
            <TextInput
              style={styles.composerInput}
              placeholder="Write a message..."
              placeholderTextColor="#85818E"
              value={messageText}
              onChangeText={setMessageText}
              multiline
              maxLength={4000}
            />

            <TouchableOpacity
              style={styles.sendButton}
              onPress={sendMessage}
              disabled={!messageText.trim() || sending}
            >
              {sending
                ? <ActivityIndicator color="#FFF" size="small" />
                : <Text style={styles.sendText}>↑</Text>}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </View>
    );
  }

  // MAIN DASHBOARD

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <Background />

      <ScrollView
        contentContainerStyle={styles.dashboard}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.logoSmall}>
              <Text style={styles.logoText}>t.</Text>
            </View>
            <View>
              <Text style={styles.brand}>TALK MORE</Text>
              <Text style={styles.brandSub}>YOUR SOCIAL UNIVERSE</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.menuButton}
            onPress={() => setMenuVisible(true)}
          >
            <Text style={styles.menuDots}>•••</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.eyebrow}>YOUR WORLD, YOUR PEOPLE</Text>
        <Text style={styles.greeting}>Hello, {firstName}.</Text>
        <Text style={styles.subtitle}>
          Your conversations belong here.
        </Text>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Messages</Text>
            <Text style={styles.sectionSub}>
              Your conversations, all in one place.
            </Text>
          </View>
          <View style={styles.chatCount}>
            <Text style={styles.chatCountText}>{chats.length}</Text>
          </View>
        </View>

        <View style={styles.searchBox}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            style={styles.searchInput}
            placeholder="Search with a Talk ID..."
            placeholderTextColor="#92919F"
            value={searchText}
            onChangeText={value => {
              setSearchText(value);
              setSearchResult(null);
              setSearchError('');
            }}
            onSubmitEditing={handleSearch}
            autoCapitalize="characters"
            returnKeyType="search"
          />
          <TouchableOpacity onPress={handleSearch}>
            {searchLoading
              ? <ActivityIndicator color="#FF8292" />
              : <Text style={styles.searchArrow}>↗</Text>}
          </TouchableOpacity>
        </View>

        {!!searchError && (
          <Text style={styles.searchError}>{searchError}</Text>
        )}

        {searchResult && (
          <View style={styles.resultPanel}>
            <View style={styles.avatar}>
              <Text style={styles.avatarLetter}>
                {(searchResult.displayName || 'T').charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.resultName}>
                {searchResult.displayName || 'TALK MORE User'}
              </Text>
              <Text style={styles.resultId}>
                {searchResult.talkId}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.startButton}
              onPress={() => openConversation(searchResult)}
              disabled={searchLoading}
            >
              <Text style={styles.startButtonText}>CHAT  →</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.chatList}>
          {chats.length === 0 ? (
            <View style={styles.emptyArea}>
              <View style={styles.emptyOrb}>
                <Text style={styles.emptySymbol}>◌</Text>
              </View>
              <Text style={styles.emptyTitle}>
                Your conversations start here.
              </Text>
              <Text style={styles.emptyDescription}>
                Search for someone using their Talk ID to start your first conversation.
              </Text>
            </View>
          ) : (
            chats.map(chat => (
              <TouchableOpacity
                key={chat.id}
                style={styles.chatItem}
                onPress={() => setSelectedChat(chat)}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarLetter}>
                    {(chat.otherUser?.displayName || 'T')
                      .charAt(0).toUpperCase()}
                  </Text>
                </View>

                <View style={styles.chatItemInfo}>
                  <Text style={styles.resultName}>
                    {chat.otherUser?.displayName || 'TALK MORE User'}
                  </Text>
                  <Text style={styles.chatPreview} numberOfLines={1}>
                    {chat.lastMessage || 'Start your conversation'}
                  </Text>
                </View>

                <Text style={styles.chatArrow}>›</Text>
              </TouchableOpacity>
            ))
          )}
        </View>

        <View style={styles.identityPanel}>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>YOUR PERMANENT TALK ID</Text>
            {profileLoading
              ? <ActivityIndicator color="#FF8292" />
              : <Text style={styles.identityNumber}>
                  {talkId || 'Preparing...'}
                </Text>}
          </View>
          <TouchableOpacity
            style={styles.copyButton}
            onPress={copyTalkId}
          >
            <Text style={styles.copyText}>COPY ID</Text>
          </TouchableOpacity>
        </View>

        {!!error && <Text style={styles.error}>{error}</Text>}

        <Text style={styles.footer}>
          TALK MORE · CONNECTION WITHOUT LIMITS
        </Text>
      </ScrollView>

      {/* MENU */}

      <Modal
        visible={menuVisible || profileVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setMenuVisible(false);
          setProfileVisible(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            onPress={() => {
              setMenuVisible(false);
              setProfileVisible(false);
            }}
          />

          <View style={styles.modalPanel}>
            <View style={styles.modalHeader}>
              <Text style={styles.sectionTitle}>
                {profileVisible ? 'Your account' : 'Your universe'}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setMenuVisible(false);
                  setProfileVisible(false);
                }}
              >
                <Text style={styles.closeText}>×</Text>
              </TouchableOpacity>
            </View>

            {profileVisible ? (
              <>
                <View style={styles.avatarLarge}>
                  <Text style={styles.avatarLetter}>
                    {(user.displayName || 'T').charAt(0).toUpperCase()}
                  </Text>
                </View>
                <Text style={styles.profileName}>
                  {user.displayName || 'TALK MORE User'}
                </Text>
                <Text style={styles.profileEmail}>{user.email}</Text>
                <Text style={styles.identityNumber}>{talkId}</Text>
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={copyTalkId}
                >
                  <Text style={styles.copyText}>COPY TALK ID</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.dangerButton}
                  onPress={handleSignOut}
                  disabled={loading}
                >
                  <Text style={styles.copyText}>SIGN OUT</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                {['Communities', 'Updates', 'Games'].map(item => (
                  <View key={item} style={styles.menuItem}>
                    <Text style={styles.menuItemText}>{item}</Text>
                    <Text style={styles.comingSoon}>COMING NEXT</Text>
                  </View>
                ))}
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={() => {
                    setMenuVisible(false);
                    setProfileVisible(true);
                  }}
                >
                  <Text style={styles.copyText}>VIEW MY ACCOUNT →</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* BOTTOM NAVIGATION */}

      <View style={styles.bottomBar}>
        <BlurView intensity={55} tint="dark" style={styles.bottomInner}>
          <Text style={styles.bottomActive}>⌂  HOME</Text>
          <TouchableOpacity onPress={() => setMenuVisible(true)}>
            <Text style={styles.bottomText}>◎  EXPLORE</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setProfileVisible(true)}>
            <Text style={styles.bottomText}>◉  PROFILE</Text>
          </TouchableOpacity>
        </BlurView>
      </View>
    </View>
  );
}

// LIQUID CRIMSON DESIGN

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#08090E',
  },
  glowTop: {
    position: 'absolute',
    width: 330,
    height: 330,
    borderRadius: 180,
    backgroundColor: 'rgba(190,25,60,0.15)',
    top: -190,
    right: -130,
  },
  glowBottom: {
    position: 'absolute',
    width: 300,
    height: 300,
    borderRadius: 160,
    backgroundColor: 'rgba(180,20,55,0.12)',
    bottom: 20,
    left: -210,
  },
  orbOne: {
    position: 'absolute',
    width: 210,
    height: 210,
    borderRadius: 110,
    top: 250,
    right: -160,
    borderWidth: 1,
    borderColor: 'rgba(255,150,170,0.12)',
    backgroundColor: 'rgba(210,35,70,0.035)',
  },
  orbTwo: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 80,
    bottom: 180,
    left: -120,
    borderWidth: 1,
    borderColor: 'rgba(255,150,170,0.10)',
    backgroundColor: 'rgba(210,35,70,0.035)',
  },
  loginContent: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 27,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logo: {
    width: 48,
    height: 48,
    borderRadius: 17,
    backgroundColor: '#D93654',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FF9BA8',
  },
  logoSmall: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#D93654',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FF9BA8',
  },
  logoText: {
    color: '#FFF',
    fontSize: 30,
    fontWeight: '900',
  },
  brand: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  brandSub: {
    color: '#777986',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginTop: 4,
  },
  loginHero: {
    height: 245,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 25,
  },
  heroOrb: {
    width: 132,
    height: 132,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFB3C0',
    transform: [{ rotate: '-8deg' }],
    elevation: 20,
  },
  heroText: {
    color: '#FFF',
    fontSize: 80,
    fontWeight: '900',
  },
  eyebrow: {
    color: '#FF8292',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.7,
  },
  loginTitle: {
    color: '#FFF',
    fontSize: 48,
    lineHeight: 55,
    fontWeight: '900',
    letterSpacing: -2,
    marginTop: 13,
  },
  crimson: {
    color: '#FF647C',
  },
  subtitle: {
    color: '#A5A3B1',
    fontSize: 13,
    lineHeight: 22,
    marginTop: 10,
  },
  primaryButton: {
    height: 57,
    borderRadius: 17,
    backgroundColor: '#D93654',
    borderWidth: 1,
    borderColor: '#FF8292',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
  },
  primaryText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '900',
  },
  error: {
    color: '#FF8797',
    textAlign: 'center',
    fontSize: 11,
    marginTop: 12,
  },
  dashboard: {
    paddingHorizontal: 21,
    paddingTop: 55,
    paddingBottom: 145,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 37,
  },
  menuButton: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,140,160,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuDots: {
    color: '#FF8292',
    fontSize: 22,
    fontWeight: '900',
    marginTop: -9,
  },
  greeting: {
    color: '#FFF',
    fontSize: 35,
    fontWeight: '900',
    marginTop: 9,
    letterSpacing: -1,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 38,
    marginBottom: 17,
  },
  sectionTitle: {
    color: '#FFF',
    fontSize: 27,
    fontWeight: '900',
  },
  sectionSub: {
    color: '#9693A0',
    fontSize: 11,
    marginTop: 5,
  },
  chatCount: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: 'rgba(220,50,80,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,130,150,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatCountText: {
    color: '#FF9BA8',
    fontWeight: '900',
  },
  searchBox: {
    minHeight: 57,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.065)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  searchIcon: {
    color: '#FF8292',
    fontSize: 27,
    marginRight: 9,
  },
  searchInput: {
    color: '#FFF',
    flex: 1,
    fontSize: 12,
    paddingVertical: 13,
  },
  searchArrow: {
    color: '#FF8292',
    fontSize: 21,
    paddingHorizontal: 5,
  },
  searchError: {
    color: '#FF8797',
    fontSize: 11,
    marginTop: 10,
  },
  resultPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    marginTop: 13,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,130,150,0.28)',
    gap: 11,
  },
  avatar: {
    width: 47,
    height: 47,
    borderRadius: 17,
    backgroundColor: '#9F2945',
    borderWidth: 1,
    borderColor: '#FF9BA8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarSmall: {
    width: 42,
    height: 42,
    borderRadius: 15,
    backgroundColor: '#9F2945',
    borderWidth: 1,
    borderColor: '#FF9BA8',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  avatarLarge: {
    width: 75,
    height: 75,
    borderRadius: 25,
    backgroundColor: '#9F2945',
    borderWidth: 1,
    borderColor: '#FF9BA8',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginTop: 10,
  },
  avatarLetter: {
    color: '#FFF',
    fontSize: 23,
    fontWeight: '900',
  },
  resultName: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '900',
  },
  resultId: {
    color: '#FF8292',
    fontSize: 10,
    marginTop: 5,
  },
  startButton: {
    backgroundColor: '#D93654',
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 12,
  },
  startButtonText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: '900',
  },
  chatList: {
    marginTop: 12,
  },
  emptyArea: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 48,
  },
  emptyOrb: {
    width: 126,
    height: 126,
    borderRadius: 65,
    borderWidth: 1,
    borderColor: 'rgba(255,130,150,0.25)',
    backgroundColor: 'rgba(255,255,255,0.025)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptySymbol: {
    color: '#FF9BA8',
    fontSize: 53,
  },
  emptyTitle: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: 24,
  },
  emptyDescription: {
    color: '#9995A2',
    fontSize: 11,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 9,
  },
  chatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.075)',
    gap: 12,
  },
  chatItemInfo: {
    flex: 1,
  },
  chatPreview: {
    color: '#9995A2',
    fontSize: 11,
    marginTop: 6,
  },
  chatArrow: {
    color: '#FF8292',
    fontSize: 25,
  },
  identityPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.055)',
    borderWidth: 1,
    borderColor: 'rgba(255,120,145,0.25)',
    marginTop: 18,
  },
  identityNumber: {
    color: '#FF8292',
    fontSize: 18,
    fontWeight: '900',
    marginTop: 8,
    letterSpacing: 1,
  },
  copyButton: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,130,146,0.35)',
  },
  copyText: {
    color: '#FF9BA8',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },
  footer: {
    color: '#555663',
    fontSize: 8,
    textAlign: 'center',
    letterSpacing: 1.2,
    marginTop: 30,
  },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 17,
    paddingTop: 53,
    paddingBottom: 17,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.09)',
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  backText: {
    color: '#FF9BA8',
    fontSize: 34,
    lineHeight: 37,
  },
  chatName: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '900',
  },
  chatId: {
    color: '#FF8292',
    fontSize: 10,
    marginTop: 4,
  },
  onlineDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#E85B75',
  },
  messageList: {
    paddingHorizontal: 15,
    paddingVertical: 20,
    flexGrow: 1,
    justifyContent: 'flex-end',
  },
  messageRow: {
    flexDirection: 'row',
    marginVertical: 5,
  },
  myMessageRow: {
    justifyContent: 'flex-end',
  },
  theirMessageRow: {
    justifyContent: 'flex-start',
  },
  messageBubble: {
    maxWidth: '83%',
    paddingHorizontal: 14,
    paddingTop: 11,
    paddingBottom: 7,
    borderRadius: 18,
    borderWidth: 1,
  },
  myBubble: {
    backgroundColor: 'rgba(190,35,70,0.65)',
    borderColor: 'rgba(255,140,160,0.4)',
    borderBottomRightRadius: 5,
  },
  theirBubble: {
    backgroundColor: 'rgba(255,255,255,0.075)',
    borderColor: 'rgba(255,255,255,0.13)',
    borderBottomLeftRadius: 5,
  },
  messageText: {
    color: '#FFF',
    fontSize: 13,
    lineHeight: 20,
  },
  messageMeta: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 5,
    marginTop: 5,
  },
  messageTime: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 8,
  },
  readMark: {
    color: '#FFB1BE',
    fontSize: 9,
    fontWeight: '900',
  },
  chatEmpty: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  chatEmptySymbol: {
    color: '#FF8292',
    fontSize: 43,
  },
  chatEmptyTitle: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '900',
    marginTop: 13,
  },
  chatEmptyText: {
    color: '#9995A2',
    fontSize: 11,
    marginTop: 7,
    textAlign: 'center',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 13,
    paddingVertical: 12,
    paddingBottom: Platform.OS === 'android' ? 15 : 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.09)',
    backgroundColor: 'rgba(8,9,14,0.92)',
    gap: 9,
  },
  composerInput: {
    flex: 1,
    maxHeight: 110,
    minHeight: 45,
    color: '#FFF',
    fontSize: 13,
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.075)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.13)',
  },
  sendButton: {
    width: 45,
    height: 45,
    borderRadius: 16,
    backgroundColor: '#D93654',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FF8292',
  },
  sendText: {
    color: '#FFF',
    fontSize: 25,
    fontWeight: '900',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 15,
    left: 18,
    right: 18,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  bottomInner: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 17,
  },
  bottomActive: {
    color: '#FF8292',
    fontSize: 10,
    fontWeight: '900',
  },
  bottomText: {
    color: '#9995A2',
    fontSize: 10,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.78)',
    justifyContent: 'center',
    padding: 20,
  },
  modalPanel: {
    padding: 21,
    borderRadius: 25,
    backgroundColor: '#171018',
    borderWidth: 1,
    borderColor: 'rgba(255,130,150,0.35)',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  closeText: {
    color: '#FF9BA8',
    fontSize: 28,
  },
  menuItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  menuItemText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '800',
  },
  comingSoon: {
    color: '#FF8292',
    fontSize: 8,
    fontWeight: '900',
  },
  secondaryButton: {
    padding: 14,
    borderRadius: 13,
    backgroundColor: 'rgba(220,50,80,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,130,150,0.3)',
    alignItems: 'center',
    marginTop: 17,
  },
  dangerButton: {
    padding: 14,
    borderRadius: 13,
    backgroundColor: 'rgba(150,30,50,0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255,100,130,0.3)',
    alignItems: 'center',
    marginTop: 10,
  },
  profileName: {
    color: '#FFF',
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '900',
    marginTop: 13,
  },
  profileEmail: {
    color: '#9995A2',
    textAlign: 'center',
    fontSize: 11,
    marginTop: 5,
  },
});
