
import React, { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, TextInput, StyleSheet,
  StatusBar, FlatList, ActivityIndicator, KeyboardAvoidingView,
  Platform, Keyboard, Modal, Image, Share, ScrollView,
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
  setDoc, updateDoc, collection, query, where,
  onSnapshot, addDoc, serverTimestamp, arrayUnion,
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
  about?: string;
};

type Chat = {
  id: string;
  memberUids: string[];
  lastMessage?: string;
  lastMessageAt?: any;
  lastSenderId?: string;
  otherUser?: Profile;
};

type Message = {
  id: string;
  senderId: string;
  text: string;
  createdAt?: any;
  readBy?: string[];
};

const db = getFirestore();

function Avatar({
  profile,
  size = 58,
}: {
  profile?: Profile | null;
  size?: number;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const name = profile?.displayName || 'T';

  return (
    <View style={[
      styles.avatar,
      { width: size, height: size, borderRadius: size * 0.38 },
    ]}>
      {profile?.photoURL && !imageFailed ? (
        <Image
          source={{ uri: profile.photoURL }}
          style={{
            width: size,
            height: size,
            borderRadius: size * 0.38,
          }}
          onError={() => setImageFailed(true)}
        />
      ) : (
        <Text style={{ color: '#FFF', fontSize: size * 0.42, fontWeight: '900' }}>
          {name.charAt(0).toUpperCase()}
        </Text>
      )}
    </View>
  );
}

function formatTime(value: any) {
  if (!value?.toDate) return '';
  const date = value.toDate();
  const now = new Date();

  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  return date.toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
  });
}

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [myProfile, setMyProfile] = useState<Profile | null>(null);
  const [talkId, setTalkId] = useState('');

  const [loading, setLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const [chats, setChats] = useState<Chat[]>([]);
  const [selectedChat, setSelectedChat] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageText, setMessageText] = useState('');

  const [searchText, setSearchText] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResult, setSearchResult] = useState<Profile | null>(null);
  const [searchError, setSearchError] = useState('');

  const [activeFilter, setActiveFilter] = useState('All');
  const [menuVisible, setMenuVisible] = useState(false);
  const [profileVisible, setProfileVisible] = useState(false);
  const [viewingProfile, setViewingProfile] = useState<Profile | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);

  const [editName, setEditName] = useState('');
  const [editAbout, setEditAbout] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // CREATE OR LOAD ACCOUNT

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
            about: '',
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

    const publicRef = doc(db, 'publicProfiles', firebaseUser.uid);
    const oldPublic = await getDoc(publicRef);

    const about = oldPublic.exists()
      ? oldPublic.data()?.about || ''
      : '';

    const profile: Profile = {
      uid: firebaseUser.uid,
      talkId: id,
      displayName: firebaseUser.displayName || 'TALK MORE User',
      photoURL: firebaseUser.photoURL || '',
      about,
    };

    await setDoc(publicRef, profile, { merge: true });

    return profile;
  };

  // AUTH LISTENER

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      getAuth(),
      async authenticatedUser => {
        setUser(authenticatedUser);
        setMyProfile(null);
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
          const profile = await createTalkMoreProfile(authenticatedUser);
          setMyProfile(profile);
          setTalkId(profile.talkId);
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

  // GOOGLE SIGN IN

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
      setViewingProfile(null);
    } catch (e) {
      console.log('Sign-out error:', e);
    } finally {
      setLoading(false);
    }
  };

  // SEARCH TALK ID

  const handleSearch = async () => {
    Keyboard.dismiss();
    setSearchResult(null);
    setSearchError('');

    const id = searchText.trim().toUpperCase();

    if (!/^TM-\d{8}$/.test(id)) {
      setSearchError('Enter a valid Talk ID, e.g. TM-12345678.');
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

      const publicDoc = await getDoc(
        doc(db, 'publicProfiles', targetUid)
      );

      if (!publicDoc.exists()) {
        setSearchError('This person has not set up their public profile yet.');
        return;
      }

      setSearchResult(publicDoc.data() as Profile);
    } catch (e: any) {
      console.log('Search error:', e);
      setSearchError('Search failed. Check your connection.');
    } finally {
      setSearchLoading(false);
    }
  };

  // OPEN PROFILE VIEW

  const openPersonProfile = (profile: Profile) => {
    setViewingProfile(profile);
    setProfileVisible(true);
    setMenuVisible(false);
  };

  // EDIT MY PROFILE

  const beginProfileEdit = () => {
    if (!myProfile) return;

    setEditName(myProfile.displayName || '');
    setEditAbout(myProfile.about || '');
    setEditingProfile(true);
  };

  const saveProfile = async () => {
    if (!user || !myProfile) return;

    const name = editName.trim();
    const about = editAbout.trim();

    if (!name) {
      setError('Your display name cannot be empty.');
      return;
    }

    if (name.length > 40 || about.length > 160) {
      setError('Name or About text is too long.');
      return;
    }

    setSavingProfile(true);
    setError('');

    try {
      const updated: Profile = {
        ...myProfile,
        displayName: name,
        about,
      };

      await updateDoc(doc(db, 'users', user.uid), {
        displayName: name,
        about,
      });

      await setDoc(
        doc(db, 'publicProfiles', user.uid),
        {
          uid: user.uid,
          talkId: talkId,
          displayName: name,
          photoURL: myProfile.photoURL || '',
          about,
        },
        { merge: true }
      );

      setMyProfile(updated);
      setViewingProfile(updated);
      setEditingProfile(false);
      setProfileVisible(true);
    } catch (e: any) {
      console.log('Save profile error:', e);
      setError('Could not save your profile. Please try again.');
    } finally {
      setSavingProfile(false);
    }
  };

  // COPY AND SHARE TALK ID

  const copyTalkId = () => {
    if (!talkId) return;
    Clipboard.setString(talkId);
    setError('Talk ID copied.');
  };

  const shareTalkId = async () => {
    if (!talkId) return;

    try {
      await Share.share({
        message: `Find me on TALK MORE!\nMy Talk ID: ${talkId}\nSearch my ID and start chatting with me.`,
      });
    } catch (e) {
      console.log('Share error:', e);
    }
  };

  // CREATE OR OPEN CHAT

  const openConversation = async (person: Profile) => {
    if (!user || person.uid === user.uid) return;

    setSearchLoading(true);

    try {
      const members = [user.uid, person.uid].sort();
      const conversationId = members.join('__');
      const conversationRef = doc(db, 'conversations', conversationId);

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

      setProfileVisible(false);
      setViewingProfile(null);
      setSearchResult(null);
      setSearchText('');
      setSearchError('');
      Keyboard.dismiss();
    } catch (e: any) {
      console.log('Open conversation error:', e);
      setSearchError('Could not open this conversation.');
    } finally {
      setSearchLoading(false);
    }
  };

  // LIVE CHAT LIST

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
          console.log('Chat list error:', e);
        }
      },
      e => console.log('Chat listener error:', e)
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

        loaded.forEach(message => {
          if (
            message.senderId !== user.uid &&
            !(message.readBy || []).includes(user.uid)
          ) {
            updateDoc(
              doc(
                db, 'conversations', selectedChat.id,
                'messages', message.id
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
    if (text.length > 4000) return;

    setSending(true);
    setMessageText('');

    try {
      await addDoc(
        collection(db, 'conversations', selectedChat.id, 'messages'),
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
      setError('Message could not be sent. Try again.');
    } finally {
      setSending(false);
    }
  };

  // FILTERED CHAT LIST

  const filteredChats = chats.filter(chat => {
    const name = (chat.otherUser?.displayName || '').toLowerCase();
    const search = searchText.trim().toLowerCase();

    const matchesName = !search || name.includes(search);

    if (activeFilter === 'Unread') {
      return matchesName && chat.lastSenderId !== user?.uid &&
        !!chat.lastMessage;
    }

    if (activeFilter === 'Favorites' || activeFilter === 'Groups') {
      return false;
    }

    return matchesName;
  });

  // BACKGROUND

  const Background = () => (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={styles.glowOne} />
      <View style={styles.glowTwo} />
    </View>
  );

  // LOADING PROFILE

  if (user && profileLoading && !myProfile) {
    return (
      <View style={styles.loadingScreen}>
        <StatusBar barStyle="light-content" />
        <ActivityIndicator color="#FF647D" size="large" />
        <Text style={styles.loadingText}>Preparing your TALK MORE account...</Text>
      </View>
    );
  }

  // LOGIN

  if (!user) {
    return (
      <View style={styles.loginScreen}>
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

          <View style={styles.loginOrb}>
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
            <Text style={{ color: '#FF647D' }}>messaging.</Text>
          </Text>

          <Text style={styles.loginSubtitle}>
            Your people. Your conversations.{'\n'}
            Your world, all in one place.
          </Text>

          <TouchableOpacity
            style={styles.googleButton}
            onPress={handleGoogleSignIn}
            disabled={loading}
          >
            {loading
              ? <ActivityIndicator color="#FFF" />
              : <Text style={styles.googleText}>G   CONTINUE WITH GOOGLE</Text>}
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
      <View style={styles.screen}>
        <StatusBar barStyle="light-content" />
        <Background />

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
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

            <TouchableOpacity
              onPress={() => person && openPersonProfile(person)}
            >
              <Avatar profile={person} size={43} />
            </TouchableOpacity>

            <TouchableOpacity
              style={{ flex: 1, marginLeft: 11 }}
              onPress={() => person && openPersonProfile(person)}
            >
              <Text style={styles.chatName}>{personName}</Text>
              <Text style={styles.chatId}>{person?.talkId || 'TALK MORE'}</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={() => setMenuVisible(true)}>
              <Text style={styles.headerDots}>⋮</Text>
            </TouchableOpacity>
          </View>

          <FlatList
            data={messages}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.messageList}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.chatEmpty}>
                <Text style={styles.emptySymbol}>◌</Text>
                <Text style={styles.emptyTitle}>Say hello.</Text>
                <Text style={styles.emptyDescription}>
                  Your conversation starts here.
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
                          : ''}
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

          {!!error && <Text style={styles.error}>{error}</Text>}

          <View style={styles.composer}>
            <TextInput
              style={styles.composerInput}
              placeholder="Message..."
              placeholderTextColor="#777"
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
                ? <ActivityIndicator color="#FFF" />
                : <Text style={styles.sendText}>↑</Text>}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </View>
    );
  }

  // MAIN DASHBOARD

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <Background />

      <View style={styles.dashboard}>
        {/* TOP HEADER */}

        <View style={styles.topHeader}>
          <Text style={styles.dashboardTitle}>Talk More</Text>

          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.headerIcon}
              onPress={() => setMenuVisible(true)}
            >
              <Text style={styles.headerIconText}>⌕</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.headerIcon}
              onPress={() => setMenuVisible(true)}
            >
              <Text style={styles.headerDots}>⋮</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* SEARCH */}

        <View style={styles.dashboardSearch}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            style={styles.dashboardSearchInput}
            placeholder="Search chats or enter a Talk ID..."
            placeholderTextColor="#858990"
            value={searchText}
            onChangeText={value => {
              setSearchText(value);
              setSearchResult(null);
              setSearchError('');
            }}
            onSubmitEditing={() => {
              if (/^TM-/i.test(searchText.trim())) {
                handleSearch();
              }
            }}
            autoCapitalize="characters"
            returnKeyType="search"
          />
          {searchLoading
            ? <ActivityIndicator color="#FF8292" />
            : (
              <TouchableOpacity onPress={handleSearch}>
                <Text style={styles.searchGo}>↗</Text>
              </TouchableOpacity>
            )}
        </View>

        {!!searchError && (
          <Text style={styles.searchError}>{searchError}</Text>
        )}

        {/* TALK ID SEARCH RESULT */}

        {searchResult && (
          <View style={styles.searchResult}>
            <TouchableOpacity
              style={styles.searchPerson}
              onPress={() => openPersonProfile(searchResult)}
            >
              <Avatar profile={searchResult} size={48} />
              <View style={{ flex: 1 }}>
                <Text style={styles.personName}>
                  {searchResult.displayName}
                </Text>
                <Text style={styles.personId}>{searchResult.talkId}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.chatNowButton}
              onPress={() => openConversation(searchResult)}
            >
              <Text style={styles.chatNowText}>CHAT</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* FILTER CHIPS */}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filters}
          contentContainerStyle={{ alignItems: 'center' }}
        >
          {['All', 'Unread', 'Favorites', 'Groups'].map(item => (
            <TouchableOpacity
              key={item}
              onPress={() => setActiveFilter(item)}
              style={[
                styles.filterChip,
                activeFilter === item && styles.filterChipActive,
              ]}
            >
              <Text style={[
                styles.filterText,
                activeFilter === item && styles.filterTextActive,
              ]}>
                {item}
                {item === 'Unread'
                  ? ` ${chats.filter(c =>
                      c.lastSenderId !== user.uid && !!c.lastMessage
                    ).length}`
                  : ''}
              </Text>
            </TouchableOpacity>
          ))}

          <TouchableOpacity
            style={styles.addChip}
            onPress={() => {
              setSearchText('TM-');
              setSearchError('Enter the full Talk ID to find someone.');
            }}
          >
            <Text style={styles.addChipText}>+</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* CHAT LIST */}

        <FlatList
          data={filteredChats}
          keyExtractor={item => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.chatListContent}
          ListEmptyComponent={
            <View style={styles.emptyChats}>
              <Text style={styles.emptyChatsTitle}>
                {activeFilter === 'All'
                  ? 'Your chats will appear here'
                  : `No ${activeFilter.toLowerCase()} chats`}
              </Text>
              <Text style={styles.emptyChatsText}>
                Search someone's Talk ID above to start a conversation.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const name = item.otherUser?.displayName || 'TALK MORE User';
            const unread = item.lastSenderId !== user.uid &&
              !!item.lastMessage;

            return (
              <TouchableOpacity
                style={styles.chatItem}
                onPress={() => setSelectedChat(item)}
              >
                <TouchableOpacity
                  onPress={() => item.otherUser &&
                    openPersonProfile(item.otherUser)}
                >
                  <Avatar profile={item.otherUser} size={59} />
                </TouchableOpacity>

                <View style={styles.chatItemInfo}>
                  <View style={styles.chatTitleRow}>
                    <Text style={styles.personName} numberOfLines={1}>
                      {name}
                    </Text>
                    <Text style={styles.chatTime}>
                      {formatTime(item.lastMessageAt)}
                    </Text>
                  </View>

                  <View style={styles.previewRow}>
                    <Text
                      style={styles.chatPreview}
                      numberOfLines={1}
                    >
                      {item.lastMessage || 'Start a conversation'}
                    </Text>
                    {unread && (
                      <View style={styles.unreadDot} />
                    )}
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />

        {/* MY TALK ID STRIP */}

        <TouchableOpacity
          style={styles.myIdStrip}
          onPress={() => openPersonProfile(myProfile!)}
        >
          <Avatar profile={myProfile} size={37} />
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.myIdLabel}>YOUR TALK ID</Text>
            <Text style={styles.myIdValue}>{talkId || 'Preparing...'}</Text>
          </View>
          <TouchableOpacity
            style={styles.copyIconButton}
            onPress={copyTalkId}
          >
            <Text style={styles.copyIconText}>▢</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.shareIconButton}
            onPress={shareTalkId}
          >
            <Text style={styles.shareIconText}>↗</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </View>

      {/* BOTTOM NAVIGATION */}

      <View style={styles.bottomBar}>
        <BlurView intensity={65} tint="dark" style={styles.bottomInner}>
          <TouchableOpacity style={styles.navItem}>
            <Text style={styles.navIconActive}>▤</Text>
            <Text style={styles.navTextActive}>Chats</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navItem}
            onPress={() => setMenuVisible(true)}
          >
            <Text style={styles.navIcon}>♧</Text>
            <Text style={styles.navText}>Calls</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navItem}
            onPress={() => setMenuVisible(true)}
          >
            <Text style={styles.navIcon}>◉</Text>
            <Text style={styles.navText}>Updates</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navItem}
            onPress={() => setMenuVisible(true)}
          >
            <Text style={styles.navIcon}>▣</Text>
            <Text style={styles.navText}>Tools</Text>
          </TouchableOpacity>
        </BlurView>
      </View>

      {/* PROFILE AND MENU MODALS */}

      <Modal
        visible={profileVisible || menuVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setProfileVisible(false);
          setMenuVisible(false);
          setViewingProfile(null);
          setEditingProfile(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            onPress={() => {
              setProfileVisible(false);
              setMenuVisible(false);
              setViewingProfile(null);
              setEditingProfile(false);
            }}
          />

          <View style={styles.modalPanel}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {profileVisible
                  ? editingProfile
                    ? 'Edit profile'
                    : viewingProfile?.uid === user.uid
                      ? 'My profile'
                      : 'Profile'
                  : 'Your universe'}
              </Text>

              <TouchableOpacity
                onPress={() => {
                  setProfileVisible(false);
                  setMenuVisible(false);
                  setViewingProfile(null);
                  setEditingProfile(false);
                }}
              >
                <Text style={styles.closeText}>×</Text>
              </TouchableOpacity>
            </View>

            {profileVisible && viewingProfile && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {editingProfile ? (
                  <>
                    <View style={{ alignItems: 'center', marginBottom: 20 }}>
                      <Avatar profile={myProfile} size={86} />
                      <Text style={styles.photoNote}>
                        Your Google profile photo
                      </Text>
                    </View>

                    <Text style={styles.fieldLabel}>DISPLAY NAME</Text>
                    <TextInput
                      style={styles.editInput}
                      value={editName}
                      onChangeText={setEditName}
                      placeholder="Your name"
                      placeholderTextColor="#777"
                      maxLength={40}
                    />

                    <Text style={styles.fieldLabel}>ABOUT</Text>
                    <TextInput
                      style={[styles.editInput, styles.aboutInput]}
                      value={editAbout}
                      onChangeText={setEditAbout}
                      placeholder="Tell people a little about yourself..."
                      placeholderTextColor="#777"
                      multiline
                      maxLength={160}
                    />

                    <Text style={styles.characterCount}>
                      {editAbout.length}/160
                    </Text>

                    <TouchableOpacity
                      style={styles.saveButton}
                      onPress={saveProfile}
                      disabled={savingProfile}
                    >
                      {savingProfile
                        ? <ActivityIndicator color="#FFF" />
                        : <Text style={styles.saveButtonText}>SAVE PROFILE</Text>}
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.cancelButton}
                      onPress={() => setEditingProfile(false)}
                    >
                      <Text style={styles.cancelButtonText}>CANCEL</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <View style={styles.profileHero}>
                      <View style={styles.profileAvatarRing}>
                        <Avatar profile={viewingProfile} size={94} />
                      </View>

                      <Text style={styles.profileDisplayName}>
                        {viewingProfile.displayName}
                      </Text>

                      <Text style={styles.profileTalkId}>
                        {viewingProfile.talkId}
                      </Text>
                    </View>

                    <View style={styles.aboutPanel}>
                      <Text style={styles.fieldLabel}>ABOUT</Text>
                      <Text style={styles.aboutText}>
                        {viewingProfile.about?.trim() ||
                          'This person has not added an About description yet.'}
                      </Text>
                    </View>

                    {viewingProfile.uid === user.uid ? (
                      <>
                        <TouchableOpacity
                          style={styles.saveButton}
                          onPress={beginProfileEdit}
                        >
                          <Text style={styles.saveButtonText}>EDIT PROFILE</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.profileAction}
                          onPress={copyTalkId}
                        >
                          <Text style={styles.profileActionText}>
                            COPY TALK ID
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.profileAction}
                          onPress={shareTalkId}
                        >
                          <Text style={styles.profileActionText}>
                            SHARE MY TALK ID ↗
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.signOutButton}
                          onPress={handleSignOut}
                          disabled={loading}
                        >
                          <Text style={styles.signOutText}>SIGN OUT</Text>
                        </TouchableOpacity>
                      </>
                    ) : (
                      <TouchableOpacity
                        style={styles.saveButton}
                        onPress={() => openConversation(viewingProfile)}
                      >
                        <Text style={styles.saveButtonText}>
                          START CHATTING →
                        </Text>
                      </TouchableOpacity>
                    )}
                  </>
                )}
              </ScrollView>
            )}

            {!profileVisible && menuVisible && (
              <View>
                {[
                  ['Communities', 'Groups and shared spaces'],
                  ['Updates', 'Stories and status updates'],
                  ['Games', 'Play together'],
                  ['My profile', 'Your identity on TALK MORE'],
                ].map(([title, subtitle]) => (
                  <TouchableOpacity
                    key={title}
                    style={styles.menuItem}
                    onPress={() => {
                      setMenuVisible(false);

                      if (title === 'My profile' && myProfile) {
                        openPersonProfile(myProfile);
                      } else {
                        setError(`${title} is coming in a future update.`);
                      }
                    }}
                  >
                    <View>
                      <Text style={styles.menuItemTitle}>{title}</Text>
                      <Text style={styles.menuItemSubtitle}>{subtitle}</Text>
                    </View>
                    <Text style={styles.menuArrow}>›</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        </View>
      </Modal>

      {!!error && !selectedChat && (
        <TouchableOpacity
          style={styles.toast}
          onPress={() => setError('')}
        >
          <Text style={styles.toastText}>{error}   ×</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// LIQUID CRIMSON / DARK DASHBOARD

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#090C0F',
  },
  loadingScreen: {
    flex: 1,
    backgroundColor: '#090C0F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: '#AAA',
    fontSize: 12,
    marginTop: 16,
  },
  glowOne: {
    position: 'absolute',
    width: 300,
    height: 300,
    borderRadius: 160,
    backgroundColor: 'rgba(160,25,50,0.10)',
    top: -210,
    right: -160,
  },
  glowTwo: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 140,
    backgroundColor: 'rgba(160,25,50,0.07)',
    bottom: 30,
    left: -200,
  },
  loginScreen: {
    flex: 1,
    backgroundColor: '#090C0F',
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
  loginOrb: {
    height: 235,
    alignItems: 'center',
    justifyContent: 'center',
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
    marginTop: 13,
  },
  loginSubtitle: {
    color: '#A5A3B1',
    fontSize: 13,
    lineHeight: 22,
    marginTop: 10,
  },
  googleButton: {
    height: 57,
    borderRadius: 17,
    backgroundColor: '#D93654',
    borderWidth: 1,
    borderColor: '#FF8292',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
  },
  googleText: {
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

  // DASHBOARD

  dashboard: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? 43 : 55,
    paddingHorizontal: 20,
    paddingBottom: 145,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  dashboardTitle: {
    color: '#F7F7F8',
    fontSize: 29,
    fontWeight: '900',
    letterSpacing: -1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 17,
  },
  headerIcon: {
    width: 35,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconText: {
    color: '#F5F5F5',
    fontSize: 31,
  },
  headerDots: {
    color: '#F5F5F5',
    fontSize: 27,
    fontWeight: '700',
  },
  dashboardSearch: {
    height: 57,
    borderRadius: 32,
    backgroundColor: '#22272B',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 17,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.035)',
  },
  searchIcon: {
    color: '#A5AAB0',
    fontSize: 29,
    marginRight: 12,
  },
  dashboardSearchInput: {
    flex: 1,
    color: '#FFF',
    fontSize: 14,
    paddingVertical: 10,
  },
  searchGo: {
    color: '#FF8292',
    fontSize: 22,
    paddingLeft: 7,
  },
  searchError: {
    color: '#FF8797',
    fontSize: 11,
    marginTop: 8,
    marginLeft: 8,
  },
  searchResult: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    marginTop: 12,
    borderRadius: 19,
    backgroundColor: '#202429',
    borderWidth: 1,
    borderColor: 'rgba(255,120,145,0.28)',
  },
  searchPerson: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  chatNowButton: {
    backgroundColor: '#C72E4C',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 15,
  },
  chatNowText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '900',
  },
  filters: {
    maxHeight: 65,
    marginTop: 25,
    marginBottom: 17,
    flexGrow: 0,
  },
  filterChip: {
    paddingHorizontal: 18,
    height: 42,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#30353A',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
  },
  filterChipActive: {
    backgroundColor: '#292D30',
    borderColor: '#44494D',
  },
  filterText: {
    color: '#92989D',
    fontSize: 13,
    fontWeight: '700',
  },
  filterTextActive: {
    color: '#F5F5F5',
  },
  addChip: {
    width: 42,
    height: 42,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#30353A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addChipText: {
    color: '#E7E7E7',
    fontSize: 25,
  },
  chatListContent: {
    paddingBottom: 15,
    flexGrow: 1,
  },
  chatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 91,
    paddingVertical: 12,
    gap: 14,
  },
  avatar: {
    backgroundColor: '#4A2630',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  chatItemInfo: {
    flex: 1,
    minWidth: 0,
  },
  chatTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  personName: {
    color: '#F5F5F6',
    fontSize: 15,
    fontWeight: '800',
    flexShrink: 1,
  },
  chatTime: {
    color: '#858B90',
    fontSize: 10,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 7,
    gap: 8,
  },
  chatPreview: {
    color: '#92989D',
    fontSize: 13,
    flex: 1,
  },
  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#D94762',
  },
  emptyChats: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 35,
    minHeight: 190,
  },
  emptyChatsTitle: {
    color: '#EDEDEF',
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptyChatsText: {
    color: '#898E94',
    fontSize: 12,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 9,
  },
  myIdStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A2024',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    borderRadius: 19,
    padding: 11,
    marginTop: 8,
  },
  myIdLabel: {
    color: '#92989D',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1.3,
  },
  myIdValue: {
    color: '#FF899A',
    fontSize: 13,
    fontWeight: '900',
    marginTop: 4,
  },
  copyIconButton: {
    width: 35,
    height: 35,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    marginLeft: 6,
  },
  copyIconText: {
    color: '#EEE',
    fontSize: 20,
  },
  shareIconButton: {
    width: 35,
    height: 35,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(210,48,78,0.20)',
    marginLeft: 6,
  },
  shareIconText: {
    color: '#FF899A',
    fontSize: 21,
  },

  // BOTTOM NAV

  bottomBar: {
    position: 'absolute',
    bottom: Platform.OS === 'android' ? 12 : 25,
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
    overflow: 'hidden',
  },
  bottomInner: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingTop: 13,
    paddingBottom: 15,
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 62,
    gap: 5,
  },
  navIcon: {
    color: '#D5D8DB',
    fontSize: 25,
  },
  navIconActive: {
    color: '#FFF',
    fontSize: 25,
  },
  navText: {
    color: '#D5D8DB',
    fontSize: 11,
    fontWeight: '700',
  },
  navTextActive: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '900',
  },

  // CHAT SCREEN

  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 47,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  backButton: {
    width: 37,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  backText: {
    color: '#FF9BA8',
    fontSize: 37,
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
  emptySymbol: {
    color: '#FF8292',
    fontSize: 43,
  },
  emptyTitle: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '900',
    marginTop: 13,
  },
  emptyDescription: {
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
    paddingBottom: 15,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.09)',
    backgroundColor: 'rgba(8,9,14,0.95)',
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

  // PROFILE AND MENU

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.78)',
    justifyContent: 'flex-end',
  },
  modalPanel: {
    maxHeight: '88%',
    paddingHorizontal: 21,
    paddingTop: 20,
    paddingBottom: 28,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: '#171C20',
    borderWidth: 1,
    borderColor: 'rgba(255,130,150,0.23)',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  modalTitle: {
    color: '#FFF',
    fontSize: 20,
    fontWeight: '900',
  },
  closeText: {
    color: '#FF9BA8',
    fontSize: 30,
  },
  profileHero: {
    alignItems: 'center',
    paddingVertical: 17,
  },
  profileAvatarRing: {
    padding: 5,
    borderRadius: 38,
    borderWidth: 1,
    borderColor: 'rgba(255,120,145,0.55)',
    backgroundColor: 'rgba(190,35,70,0.12)',
  },
  profileDisplayName: {
    color: '#FFF',
    fontSize: 22,
    fontWeight: '900',
    marginTop: 15,
  },
  profileTalkId: {
    color: '#FF899A',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 7,
    letterSpacing: 1,
  },
  aboutPanel: {
    padding: 16,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.055)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    marginTop: 8,
    marginBottom: 16,
  },
  fieldLabel: {
    color: '#FF899A',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.4,
    marginBottom: 9,
  },
  aboutText: {
    color: '#E5E5E8',
    fontSize: 13,
    lineHeight: 21,
  },
  photoNote: {
    color: '#888',
    fontSize: 10,
    marginTop: 9,
  },
  editInput: {
    minHeight: 49,
    borderRadius: 14,
    backgroundColor: '#242A2F',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    paddingHorizontal: 14,
    color: '#FFF',
    fontSize: 13,
    marginBottom: 19,
  },
  aboutInput: {
    minHeight: 100,
    textAlignVertical: 'top',
    paddingTop: 13,
  },
  characterCount: {
    color: '#858B90',
    fontSize: 10,
    textAlign: 'right',
    marginTop: -13,
    marginBottom: 13,
  },
  saveButton: {
    height: 49,
    borderRadius: 15,
    backgroundColor: '#C92F4D',
    borderWidth: 1,
    borderColor: '#F16C83',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  saveButtonText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
  },
  cancelButton: {
    alignItems: 'center',
    padding: 14,
  },
  cancelButtonText: {
    color: '#AAA',
    fontSize: 10,
    fontWeight: '900',
  },
  profileAction: {
    height: 46,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.055)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  profileActionText: {
    color: '#F0A0AE',
    fontSize: 10,
    fontWeight: '900',
  },
  signOutButton: {
    height: 46,
    borderRadius: 14,
    backgroundColor: 'rgba(150,30,50,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,100,130,0.24)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 17,
  },
  signOutText: {
    color: '#FF899A',
    fontSize: 10,
    fontWeight: '900',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 17,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.07)',
  },
  menuItemTitle: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '800',
  },
  menuItemSubtitle: {
    color: '#8F969B',
    fontSize: 10,
    marginTop: 5,
  },
  menuArrow: {
    color: '#FF899A',
    fontSize: 25,
  },
  toast: {
    position: 'absolute',
    bottom: 100,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: '#30363B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  toastText: {
    color: '#FFF',
    fontSize: 11,
  },
});
