import type { AppLanguageCode } from '../services/translationService';

type LangRow = Record<Exclude<AppLanguageCode, 'tr'>, string>;

/**
 * Reka arayüzünün tüm temel ve sık kullanılan metinleri için 7 dilli anında sözlük.
 * Anahtar: Türkçe kaynak metin -> Değerler: az, ru, de, en, zh, ko
 */
const DICT: Record<string, LangRow> = {
  // Navigasyon & Üst Başlıklar
  'Ana Sayfa': { az: 'Ana Səhifə', ru: 'Главная', de: 'Startseite', en: 'Home', zh: '首页', ko: '홈' },
  'Keşfet': { az: 'Kəşf et', ru: 'Обзор', de: 'Entdecken', en: 'Explore', zh: '探索', ko: '탐색' },
  'Oluştur': { az: 'Yarat', ru: 'Создать', de: 'Erstellen', en: 'Create', zh: '创建', ko: '만들기' },
  'Reks': { az: 'Reks', ru: 'Reks', de: 'Reks', en: 'Reks', zh: 'Reks', ko: 'Reks' },
  'Profil': { az: 'Profil', ru: 'Профиль', de: 'Profil', en: 'Profile', zh: '个人资料', ko: '프로필' },
  'Mesajlar': { az: 'Mesajlar', ru: 'Сообщения', de: 'Nachrichten', en: 'Messages', zh: '消息', ko: '메시지' },
  'Bildirimler': { az: 'Bildirişlər', ru: 'Уведомления', de: 'Benachrichtigungen', en: 'Notifications', zh: '通知', ko: '알림' },
  'Etkinlik': { az: 'Fəaliyyət', ru: 'Активность', de: 'Aktivität', en: 'Activity', zh: '动态', ko: '활동' },

  // Genel Butonlar
  'Geri': { az: 'Geri', ru: 'Назад', de: 'Zurück', en: 'Back', zh: '返回', ko: '뒤로' },
  'İleri': { az: 'İrəli', ru: 'Далее', de: 'Weiter', en: 'Next', zh: '下一步', ko: '다음' },
  'Bitti': { az: 'Bitdi', ru: 'Готово', de: 'Fertig', en: 'Done', zh: '完成', ko: '완료' },
  'Tamam': { az: 'Oldu', ru: 'ОК', de: 'OK', en: 'OK', zh: '确定', ko: '확인' },
  'Vazgeç': { az: 'İmtina', ru: 'Отмена', de: 'Abbrechen', en: 'Cancel', zh: '取消', ko: '취소' },
  'İptal': { az: 'Ləğv et', ru: 'Отмена', de: 'Abbrechen', en: 'Cancel', zh: '取消', ko: '취소' },
  'Kapat': { az: 'Bağla', ru: 'Закрыть', de: 'Schließen', en: 'Close', zh: '关闭', ko: '닫기' },
  'Kaydet': { az: 'Yadda saxla', ru: 'Сохранить', de: 'Speichern', en: 'Save', zh: '保存', ko: '저장' },
  'Ekle': { az: 'Əlavə et', ru: 'Добавить', de: 'Hinzufügen', en: 'Add', zh: '添加', ko: '추가' },
  'Sil': { az: 'Sil', ru: 'Удалить', de: 'Löschen', en: 'Delete', zh: '删除', ko: '삭제' },
  'Düzenle': { az: 'Redaktə et', ru: 'Редактировать', de: 'Bearbeiten', en: 'Edit', zh: '编辑', ko: '편집' },
  'Paylaş': { az: 'Paylaş', ru: 'Поделиться', de: 'Teilen', en: 'Share', zh: '分享', ko: '공유' },
  'Paylaş...': { az: 'Paylaş...', ru: 'Поделиться...', de: 'Teilen...', en: 'Share...', zh: '分享...', ko: '공유...' },
  'Yayınla': { az: 'Yayımla', ru: 'Опубликовать', de: 'Veröffentlichen', en: 'Publish', zh: '发布', ko: '게시' },
  'Gönder': { az: 'Göndər', ru: 'Отправить', de: 'Senden', en: 'Send', zh: '发送', ko: '보내기' },
  'Seç': { az: 'Seç', ru: 'Выбрать', de: 'Wählen', en: 'Select', zh: '选择', ko: '선택' },
  'Temizle': { az: 'Təmizlə', ru: 'Очистить', de: 'Leeren', en: 'Clear', zh: '清除', ko: '지우기' },
  'Tekrar dene': { az: 'Yenidən cəhd et', ru: 'Повторить', de: 'Erneut versuchen', en: 'Try again', zh: '重试', ko: '다시 시도' },
  'Yükleniyor...': { az: 'Yüklənir...', ru: 'Загрузка...', de: 'Wird geladen...', en: 'Loading...', zh: '加载中...', ko: '불러오는 중...' },
  'Kaydediliyor...': { az: 'Yadda saxlanılır...', ru: 'Сохранение...', de: 'Wird gespeichert...', en: 'Saving...', zh: '保存中...', ko: '저장 중...' },
  'Gönderiliyor...': { az: 'Göndərilir...', ru: 'Отправка...', de: 'Wird gesendet...', en: 'Sending...', zh: '发送中...', ko: '전송 중...' },
  'Değişiklikleri Kaydet': { az: 'Dəyişiklikləri yadda saxla', ru: 'Сохранить изменения', de: 'Änderungen speichern', en: 'Save changes', zh: '保存更改', ko: '변경 사항 저장' },
  'Aktif': { az: 'Aktiv', ru: 'Активно', de: 'Aktiv', en: 'Active', zh: '当前', ko: '사용 중' },

  // Profil & Ayarlar
  'Gönderiler': { az: 'Paylaşımlar', ru: 'Публикации', de: 'Beiträge', en: 'Posts', zh: '帖子', ko: '게시물' },
  'Repostlar': { az: 'Repostlar', ru: 'Репосты', de: 'Reposts', en: 'Reposts', zh: '转发', ko: '리포스트' },
  'gönderi': { az: 'paylaşım', ru: 'публикаций', de: 'Beiträge', en: 'posts', zh: '帖子', ko: '게시물' },
  'takipçi': { az: 'izləyici', ru: 'подписчиков', de: 'Follower', en: 'followers', zh: '粉丝', ko: '팔로워' },
  'takip': { az: 'izlənən', ru: 'подписок', de: 'Gefolgt', en: 'following', zh: '关注', ko: '팔로잉' },
  'Takipçi': { az: 'İzləyici', ru: 'Подписчики', de: 'Follower', en: 'Followers', zh: '粉丝', ko: '팔로워' },
  'Takip': { az: 'İzlənən', ru: 'Подписки', de: 'Gefolgt', en: 'Following', zh: '正在关注', ko: '팔로잉' },
  'Profili Düzenle': { az: 'Profili redaktə et', ru: 'Редактировать профиль', de: 'Profil bearbeiten', en: 'Edit Profile', zh: '编辑资料', ko: '프로필 편집' },
  'Profili düzenle': { az: 'Profili redaktə et', ru: 'Редактировать профиль', de: 'Profil bearbeiten', en: 'Edit profile', zh: '编辑资料', ko: '프로필 편집' },
  'Profili Paylaş': { az: 'Profili paylaş', ru: 'Поделиться профилем', de: 'Profil teilen', en: 'Share Profile', zh: '分享资料', ko: '프로필 공유' },
  'Takip Et': { az: 'İzlə', ru: 'Подписаться', de: 'Folgen', en: 'Follow', zh: '关注', ko: '팔로우' },
  'Takiptesin': { az: 'İzləyirsən', ru: 'Вы подписаны', de: 'Gefolgt', en: 'Following', zh: '已关注', ko: '팔로잉' },
  'Takiptesin ▾': { az: 'İzləyirsən ▾', ru: 'Вы подписаны ▾', de: 'Gefolgt ▾', en: 'Following ▾', zh: '已关注 ▾', ko: '팔로잉 ▾' },
  'Takipten çık': { az: 'İzləmədən çıx', ru: 'Отписаться', de: 'Nicht mehr folgen', en: 'Unfollow', zh: '取消关注', ko: '팔로우 취소' },
  'İstek Gönderildi': { az: 'Sorğu göndərildi', ru: 'Запрос отправлен', de: 'Angefragt', en: 'Requested', zh: '已请求', ko: '요청됨' },
  'Takip isteğini geri çek': { az: 'İzləmə sorğusunu ləğv et', ru: 'Отменить запрос', de: 'Anfrage zurückziehen', en: 'Cancel request', zh: '取消关注请求', ko: '팔로우 요청 취소' },
  'Mesaj': { az: 'Mesaj', ru: 'Сообщение', de: 'Nachricht', en: 'Message', zh: '私信', ko: '메시지' },
  'Ayarlar': { az: 'Parametrlər', ru: 'Настройки', de: 'Einstellungen', en: 'Settings', zh: '设置', ko: '설정' },
  'Kaydedilenler': { az: 'Yadda saxlanılanlar', ru: 'Сохранённое', de: 'Gespeichert', en: 'Saved', zh: '收藏', ko: '저장됨' },
  'Beğenilenler': { az: 'Bəyənilənlər', ru: 'Понравившееся', de: 'Gefällt mir', en: 'Liked', zh: '赞过', ko: '좋아요' },
  'Etiketlendiğim gönderiler': { az: 'İşarələndiyim paylaşımlar', ru: 'Отметки', de: 'Markierte Beiträge', en: 'Tagged posts', zh: '标记我的帖子', ko: '태그된 게시물' },
  'Hikâye arşivi': { az: 'Hekayə arxivi', ru: 'Архив историй', de: 'Story-Archiv', en: 'Story archive', zh: '快拍存档', ko: '스토리 보관함' },
  'Dil ve çeviri': { az: 'Dil və tərcümə', ru: 'Язык и перевод', de: 'Sprache & Übersetzung', en: 'Language & Translation', zh: '语言与翻译', ko: '언어 및 번역' },
  'Uygulama dili': { az: 'Tətbiq dili', ru: 'Язык приложения', de: 'App-Sprache', en: 'App language', zh: '应用语言', ko: '앱 언어' },
  'Otomatik çeviri dili': { az: 'Avtomatik tərcümə dili', ru: 'Язык автоперевода', de: 'Auto-Übersetzungssprache', en: 'Auto-translate language', zh: '自动翻译语言', ko: '자동 번역 언어' },
  'Uygulamadaki tüm menüler, butonlar ve arayüz yazıları seçtiğin dilde görünür.': {
    az: 'Tətbiqdəki bütün menyular, düymələr və interfeys yazıları seçdiyin dildə görünür.',
    ru: 'Все меню, кнопки и тексты интерфейса приложения отображаются на выбранном языке.',
    de: 'Alle Menüs, Schaltflächen und Oberflächentexte erscheinen in der gewählten Sprache.',
    en: 'All menus, buttons, and interface text across the app appear in your selected language.',
    zh: '应用中的所有菜单、按钮和界面文字都将以所选语言显示。',
    ko: '앱의 모든 메뉴, 버튼 및 인터페이스 텍스트가 선택한 언어로 표시됩니다.',
  },
  'Sohbette bir mesaja basılı tutup "Çevir" dediğinde mesajlar bu dile çevrilir.': {
    az: 'Söhbətdə bir mesaja basıb saxlayıb "Tərcümə et" dedikdə mesajlar bu dilə tərcümə olunur.',
    ru: 'При нажатии «Перевести» на сообщении в чате оно будет переведено на этот язык.',
    de: 'Wenn du im Chat eine Nachricht gedrückt hältst und „Übersetzen“ wählst, wird sie in diese Sprache übersetzt.',
    en: 'When you long-press a DM message and tap "Translate", it translates into this language.',
    zh: '在私信中长按消息并点击“翻译”时，消息将翻译为此语言。',
    ko: 'DM 메시지를 길게 눌러 "번역"을 선택하면 이 언어로 번역됩니다.',
  },
  'Arama geçmişi': { az: 'Zəng tarixçəsi', ru: 'История звонков', de: 'Anrufverlauf', en: 'Call history', zh: '通话记录', ko: '통화 기록' },
  'Bildirim tercihleri': { az: 'Bildiriş seçimləri', ru: 'Настройки уведомлений', de: 'Benachrichtigungen', en: 'Notification preferences', zh: '通知偏好', ko: '알림 설정' },
  'Kamera, mikrofon ve Bluetooth ayarları': {
    az: 'Kamera, mikrofon və Bluetooth parametrləri',
    ru: 'Камера, микрофон и Bluetooth',
    de: 'Kamera-, Mikrofon- & Bluetooth-Einstellungen',
    en: 'Camera, microphone & Bluetooth settings',
    zh: '相机、麦克风和蓝牙设置',
    ko: '카메라, 마이크 및 블루투스 설정',
  },
  'Özel hesap bilgileri ve güvenlik': {
    az: 'Şəxsi hesab məlumatları və təhlükəsizlik',
    ru: 'Данные аккаунта и безопасность',
    de: 'Kontodaten & Sicherheit',
    en: 'Account info & security',
    zh: '账号信息与安全',
    ko: '계정 정보 및 보안',
  },
  'Çıkış yap': { az: 'Çıxış et', ru: 'Выйти', de: 'Abmelden', en: 'Log out', zh: '退出登录', ko: '로그아웃' },
  'Gönderi oluştur': { az: 'Paylaşım yarat', ru: 'Создать публикацию', de: 'Beitrag erstellen', en: 'Create post', zh: '创建帖子', ko: '게시물 만들기' },
  'Hikâye paylaş': { az: 'Hekayə paylaş', ru: 'Поделиться историей', de: 'Story teilen', en: 'Share story', zh: '发布快拍', ko: '스토리 공유' },
  'Reks videosu paylaş': { az: 'Reks videosu paylaş', ru: 'Опубликовать Reks', de: 'Reks-Video teilen', en: 'Share Reks video', zh: '发布 Reks 视频', ko: 'Reks 동영상 공유' },
  'Not bırak...': { az: 'Qeyd yaz...', ru: 'Оставить заметку...', de: 'Notiz hinterlassen...', en: 'Leave a note...', zh: '留个便利贴...', ko: '메모 남기기...' },
  'Ortak takipçiler': { az: 'Ortaq izləyicilər', ru: 'Общие подписчики', de: 'Gemeinsame Follower', en: 'Mutual followers', zh: '共同关注', ko: '함께 아는 팔로워' },
  'Henüz gönderi yok': { az: 'Hələ paylaşım yoxdur', ru: 'Пока нет публикаций', de: 'Noch keine Beiträge', en: 'No posts yet', zh: '还没有帖子', ko: '아직 게시물이 없습니다' },
  'Henüz Reks videosu yok': { az: 'Hələ Reks videosu yoxdur', ru: 'Пока нет видео Reks', de: 'Noch keine Reks-Videos', en: 'No Reks videos yet', zh: '还没有 Reks 视频', ko: '아직 Reks 동영상이 없습니다' },
  'Henüz repost yok': { az: 'Hələ repost yoxdur', ru: 'Пока нет репостов', de: 'Noch keine Reposts', en: 'No reposts yet', zh: '还没有转发', ko: '아직 리포스트가 없습니다' },
  'Arşiv · Yalnızca sen görebilirsin': {
    az: 'Arxiv · Yalnız sən görə bilərsən',
    ru: 'Архив · Видно только вам',
    de: 'Archiv · Nur für dich sichtbar',
    en: 'Archive · Only visible to you',
    zh: '存档 · 仅自己可见',
    ko: '보관함 · 나만 볼 수 있음',
  },

  // Hikâyeler & Öne Çıkanlar
  'Hikâyen': { az: 'Hekayən', ru: 'Ваша история', de: 'Deine Story', en: 'Your story', zh: '你的快拍', ko: '내 스토리' },
  'Yeni': { az: 'Yeni', ru: 'Новое', de: 'Neu', en: 'New', zh: '新建', ko: '새로 만들기' },
  'Öne Çıkanlar': { az: 'Seçilmişlər', ru: 'Актуальное', de: 'Highlights', en: 'Highlights', zh: '精选', ko: '하이라이트' },
  'Öne Çıkar': { az: 'Önə çıxar', ru: 'В актуальное', de: 'Highlight', en: 'Highlight', zh: '设为精选', ko: '하이라이트' },
  'Öne çıkanlara ekle': { az: 'Seçilmişlərə əlavə et', ru: 'Добавить в актуальное', de: 'Zu Highlights hinzufügen', en: 'Add to highlights', zh: '添加到精选', ko: '하이라이트에 추가' },
  'Öne Çıkanlara Ekle': { az: 'Seçilmişlərə əlavə et', ru: 'Добавить в актуальное', de: 'Zu Highlights hinzufügen', en: 'Add to Highlights', zh: '添加到精选', ko: '하이라이트에 추가' },
  'Yeni öne çıkan': { az: 'Yeni seçilmiş', ru: 'Новое актуальное', de: 'Neues Highlight', en: 'New highlight', zh: '新建精选', ko: '새 하이라이트' },
  'Kapağı Düzenle': { az: 'Qapağı redaktə et', ru: 'Изменить обложку', de: 'Titelbild bearbeiten', en: 'Edit Cover', zh: '编辑封面', ko: '커버 수정' },
  'Öne çıkanı düzenle': { az: 'Seçilmişi redaktə et', ru: 'Редактировать актуальное', de: 'Highlight bearbeiten', en: 'Edit highlight', zh: '编辑精选', ko: '하이라이트 수정' },
  'Öne çıkanlardan çıkar': { az: 'Seçilmişlərdən çıxar', ru: 'Убрать из актуального', de: 'Aus Highlight entfernen', en: 'Remove from highlight', zh: '从精选移除', ko: '하이라이트에서 제거' },
  'Öne çıkanı sil': { az: 'Seçilmişi sil', ru: 'Удалить актуальное', de: 'Highlight löschen', en: 'Delete highlight', zh: '删除精选', ko: '하이라이트 삭제' },
  'Hareketler': { az: 'Fəaliyyət', ru: 'Активность', de: 'Aktivität', en: 'Activity', zh: '动态', ko: '활동' },
  'Daha Fazla': { az: 'Daha çox', ru: 'Ещё', de: 'Mehr', en: 'More', zh: '更多', ko: '더 보기' },
  'Hikâyeyi düzenle': { az: 'Hekayəni redaktə et', ru: 'Редактировать историю', de: 'Story bearbeiten', en: 'Edit story', zh: '编辑快拍', ko: '스토리 수정' },
  'Arşivle': { az: 'Arxivləşdir', ru: 'В архив', de: 'Archivieren', en: 'Archive', zh: '存档', ko: '보관' },
  'Fotoğrafı kaydet': { az: 'Şəkli yadda saxla', ru: 'Сохранить фото', de: 'Foto speichern', en: 'Save photo', zh: '保存照片', ko: '사진 저장' },
  'Videoyu kaydet': { az: 'Videonu yadda saxla', ru: 'Сохранить видео', de: 'Video speichern', en: 'Save video', zh: '保存视频', ko: '동영상 저장' },
  'Hikâyeleri aktifken arşivle.': {
    az: 'Hekayələri aktiv ikən arxivləşdir.',
    ru: 'Архивируйте истории, пока они активны.',
    de: 'Archiviere Storys, solange sie aktiv sind.',
    en: 'Archive stories while they are active.',
    zh: '在快拍有效期内将其存档。',
    ko: '스토리가 활성 상태일 때 보관하세요.',
  },
  'Herkes': { az: 'Hamı', ru: 'Все', de: 'Alle', en: 'Everyone', zh: '所有人', ko: '모든 사람' },
  'Yakın Arkadaşlar': { az: 'Yaxın dostlar', ru: 'Близкие друзья', de: 'Enge Freunde', en: 'Close Friends', zh: '挚友', ko: '친한 친구' },
  'Mesaj gönder': { az: 'Mesaj göndər', ru: 'Отправить сообщение', de: 'Nachricht senden', en: 'Send message', zh: '发消息', ko: '메시지 보내기' },
  'Galeriden seç': { az: 'Qalereyadan seç', ru: 'Из галереи', de: 'Aus Galerie', en: 'Choose from gallery', zh: '从相册选择', ko: '갤러리에서 선택' },
  'Kapak fotoğrafı seç': { az: 'Qapaq şəkli seç', ru: 'Выберите обложку', de: 'Titelbild wählen', en: 'Select cover photo', zh: '选择封面照片', ko: '커버 사진 선택' },

  // Keşfet & Arama
  'Şu anda popüler': { az: 'Hazırda populyar', ru: 'Сейчас популярно', de: 'Gerade beliebt', en: 'Trending now', zh: '当前热门', ko: '지금 인기' },
  'Sana önerilen hashtag’ler': { az: 'Sənə tövsiyə olunan heşteqlər', ru: 'Рекомендуемые хештеги', de: 'Empfohlene Hashtags', en: 'Recommended hashtags', zh: '为你推荐的标签', ko: '추천 해시태그' },
  'Son aradığın hashtag’ler': { az: 'Son axtardığın heşteqlər', ru: 'Недавние хештеги', de: 'Zuletzt gesuchte Hashtags', en: 'Recent hashtags', zh: '最近搜索的标签', ko: '최근 검색한 해시태그' },
  'Kullanıcılar': { az: 'İstifadəçilər', ru: 'Пользователи', de: 'Benutzer', en: 'Users', zh: '用户', ko: '사용자' },
  'Hashtag’ler': { az: 'Heşteqlər', ru: 'Хештеги', de: 'Hashtags', en: 'Hashtags', zh: '标签', ko: '해시태그' },
  'Son paylaşımlar': { az: 'Son paylaşımlar', ru: 'Недавние публикации', de: 'Neueste Beiträge', en: 'Recent posts', zh: '最新动态', ko: '최근 게시물' },
  'Hesaplar': { az: 'Hesablar', ru: 'Аккаунты', de: 'Konten', en: 'Accounts', zh: '账号', ko: '계정' },
  'Kullanıcı, #hashtag veya gönderi ara...': {
    az: 'İstifadəçi, #heşteq və ya paylaşım axtar...',
    ru: 'Поиск пользователей, #хештегов или публикаций...',
    de: 'Nutzer, #Hashtags oder Beiträge suchen...',
    en: 'Search users, #hashtags or posts...',
    zh: '搜索用户、#标签或帖子...',
    ko: '사용자, #해시태그 또는 게시물 검색...',
  },

  // Gönderi / Reks / Stüdyo
  'GÖNDERİ': { az: 'PAYLAŞIM', ru: 'ПОСТ', de: 'BEITRAG', en: 'POST', zh: '帖子', ko: '게시물' },
  'HİKÂYE': { az: 'HEKAYƏ', ru: 'ИСТОРИЯ', de: 'STORY', en: 'STORY', zh: '快拍', ko: '스토리' },
  'REKS': { az: 'REKS', ru: 'REKS', de: 'REKS', en: 'REKS', zh: 'REKS', ko: 'REKS' },
  'Yeni Gönderi': { az: 'Yeni paylaşım', ru: 'Новая публикация', de: 'Neuer Beitrag', en: 'New Post', zh: '新帖子', ko: '새 게시물' },
  'Yeni Reks videosu': { az: 'Yeni Reks videosu', ru: 'Новое видео Reks', de: 'Neues Reks-Video', en: 'New Reks video', zh: '新 Reks 视频', ko: '새 Reks 동영상' },
  'Videolardan Seç': { az: 'Videolardan seç', ru: 'Выбрать видео', de: 'Aus Videos wählen', en: 'Choose Video', zh: '选择视频', ko: '동영상 선택' },
  'Kamera ile Kaydet': { az: 'Kamera ilə çək', ru: 'Снять на камеру', de: 'Mit Kamera aufnehmen', en: 'Record Video', zh: '拍摄视频', ko: '카메라로 촬영' },
  'Kamera': { az: 'Kamera', ru: 'Камера', de: 'Kamera', en: 'Camera', zh: '相机', ko: '카메라' },
  'Yakınlardakiler': { az: 'Sonuncular', ru: 'Недавние', de: 'Zuletzt', en: 'Recents', zh: '最近项目', ko: '최근 항목' },
  'Videoyu düzenle': { az: 'Videonu redaktə et', ru: 'Редактировать видео', de: 'Video bearbeiten', en: 'Edit video', zh: '编辑视频', ko: '동영상 편집' },
  'Ses': { az: 'Səs', ru: 'Звук', de: 'Audio', en: 'Audio', zh: '音频', ko: '오디오' },
  'Metin': { az: 'Mətn', ru: 'Текст', de: 'Text', en: 'Text', zh: '文字', ko: '텍스트' },
  'Çıkartmalar': { az: 'Stikerlər', ru: 'Стикеры', de: 'Sticker', en: 'Stickers', zh: '贴纸', ko: '스티커' },
  'Filtreler': { az: 'Filtrlər', ru: 'Фильтры', de: 'Filter', en: 'Filters', zh: '滤镜', ko: '필터' },
  'Müzik': { az: 'Musiqi', ru: 'Музыка', de: 'Musik', en: 'Music', zh: '音乐', ko: '음악' },
  'Müzik ekle': { az: 'Musiqi əlavə et', ru: 'Добавить музыку', de: 'Musik hinzufügen', en: 'Add music', zh: '添加音乐', ko: '음악 추가' },
  'Yorumları kapat': { az: 'Şərhləri bağla', ru: 'Отключить комментарии', de: 'Kommentare deaktivieren', en: 'Turn off commenting', zh: '关闭评论', ko: '댓글 기능 해제' },
  'Ortak yazar ekle': { az: 'Ortaq müəllif əlavə et', ru: 'Добавить соавтора', de: 'Co-Autor hinzufügen', en: 'Add collaborator', zh: '添加协作者', ko: '공동 작업자 추가' },
  'Kişileri etiketle': { az: 'İnsanları işarələ', ru: 'Отметить людей', de: 'Personen markieren', en: 'Tag people', zh: '标记用户', ko: '사람 태그하기' },
  'Hikâyeye ekle': { az: 'Hekayəyə əlavə et', ru: 'Добавить в историю', de: 'Zur Story hinzufügen', en: 'Add to story', zh: '添加到快拍', ko: '스토리에 추가' },
  'Sohbette paylaş': { az: 'Söhbətdə paylaş', ru: 'Отправить в чат', de: 'Im Chat teilen', en: 'Share in chat', zh: '分享到聊天', ko: '채팅에 공유' },
  'Şikayet et': { az: 'Şikayət et', ru: 'Пожаловаться', de: 'Melden', en: 'Report', zh: '举报', ko: '신고' },
  'Engelle': { az: 'Blokla', ru: 'Заблокировать', de: 'Blockieren', en: 'Block', zh: '拉黑', ko: '차단' },
  'Yorumlar': { az: 'Şərhlər', ru: 'Комментарии', de: 'Kommentare', en: 'Comments', zh: '评论', ko: '댓글' },
  'Yorum ekle...': { az: 'Şərh yaz...', ru: 'Добавьте комментарий...', de: 'Kommentieren...', en: 'Add a comment...', zh: '添加评论...', ko: '댓글 달기...' },
  'Yenilemek için bırak': { az: 'Yeniləmək üçün burax', ru: 'Отпустите для обновления', de: 'Zum Aktualisieren loslassen', en: 'Release to refresh', zh: '松开刷新', ko: '놓아서 새로고침' },
  'Yenileniyor...': { az: 'Yenilənir...', ru: 'Обновление...', de: 'Wird aktualisiert...', en: 'Refreshing...', zh: '正在刷新...', ko: '새로고침 중...' },
  'Yenilemek için çek': { az: 'Yeniləmək üçün çək', ru: 'Потяните для обновления', de: 'Zum Aktualisieren ziehen', en: 'Pull to refresh', zh: '下拉刷新', ko: '당겨서 새로고침' },

  // Mesajlaşma / DM / Çeviri / Transkript
  'Sohbetler': { az: 'Söhbətlər', ru: 'Чаты', de: 'Chats', en: 'Chats', zh: '聊天', ko: '채팅' },
  'İstekler': { az: 'Sorğular', ru: 'Запросы', de: 'Anfragen', en: 'Requests', zh: '请求', ko: '요청' },
  'Notlar': { az: 'Qeydlər', ru: 'Заметки', de: 'Notizen', en: 'Notes', zh: '便利贴', ko: '메모' },
  'Mesaj...': { az: 'Mesaj...', ru: 'Сообщение...', de: 'Nachricht...', en: 'Message...', zh: '发消息...', ko: '메시지...' },
  'Mesaj yaz...': { az: 'Mesaj yaz...', ru: 'Напишите сообщение...', de: 'Nachricht schreiben...', en: 'Write a message...', zh: '输入消息...', ko: '메시지 입력...' },
  'Yanıtla': { az: 'Cavabla', ru: 'Ответить', de: 'Antworten', en: 'Reply', zh: '回复', ko: '답장' },
  'Kopyala': { az: 'Kopyala', ru: 'Копировать', de: 'Kopieren', en: 'Copy', zh: '复制', ko: '복사' },
  'İlet': { az: 'Yönləndir', ru: 'Переслать', de: 'Weiterleiten', en: 'Forward', zh: '转发', ko: '전달' },
  'Çevir': { az: 'Tərcümə et', ru: 'Перевести', de: 'Übersetzen', en: 'Translate', zh: '翻译', ko: '번역' },
  'Çeviriyi gizle': { az: 'Tərcüməni gizlət', ru: 'Скрыть перевод', de: 'Übersetzung ausblenden', en: 'Hide translation', zh: '隐藏翻译', ko: '번역 숨기기' },
  'Çevriliyor...': { az: 'Tərcümə olunur...', ru: 'Перевод...', de: 'Wird übersetzt...', en: 'Translating...', zh: '正在翻译...', ko: '번역 중...' },
  'Transkriptini ver': { az: 'Transkriptini göstər', ru: 'Расшифровать', de: 'Transkribieren', en: 'Show transcript', zh: '转为文字', ko: '텍스트 변환' },
  'Transkripti gör': { az: 'Transkripti gör', ru: 'Показать расшифровку', de: 'Transkript anzeigen', en: 'View transcript', zh: '查看转写', ko: '텍스트 보기' },
  'Transkripti gizle': { az: 'Transkripti gizlət', ru: 'Скрыть расшифровку', de: 'Transkript ausblenden', en: 'Hide transcript', zh: '隐藏转写', ko: '텍스트 숨기기' },
  'Metne çevriliyor...': { az: 'Mətnə çevrilir...', ru: 'Расшифровка...', de: 'Wird transkribiert...', en: 'Transcribing...', zh: '正在转写...', ko: '텍스트 변환 중...' },
  'Metne çevrilemiyor': { az: 'Mətnə çevrilə bilmir', ru: 'Не удалось расшифровать', de: 'Transkription nicht möglich', en: 'Unable to transcribe', zh: '无法转写为文字', ko: '텍스트로 변환할 수 없음' },
  'Ses hazırlanıyor...': { az: 'Səs hazırlanır...', ru: 'Подготовка аудио...', de: 'Audio wird vorbereitet...', en: 'Preparing audio...', zh: '正在准备音频...', ko: '오디오 준비 중...' },
  'Ses analiz ediliyor...': { az: 'Səs təhlil edilir...', ru: 'Анализ аудио...', de: 'Audio wird analysiert...', en: 'Analyzing audio...', zh: '正在分析音频...', ko: '오디오 분석 중...' },
  'Ses çözümleniyor...': { az: 'Səs işlənir...', ru: 'Декодирование аудио...', de: 'Audio wird dekodiert...', en: 'Decoding audio...', zh: '正在解码音频...', ko: '오디오 디코딩 중...' },
  'Sesli mesaj': { az: 'Səsli mesaj', ru: 'Голосовое сообщение', de: 'Sprachnachricht', en: 'Voice message', zh: '语音消息', ko: '음성 메시지' },
  'Sabitle (en fazla 3)': { az: 'Sabitlə (maks. 3)', ru: 'Закрепить (до 3)', de: 'Anheften (max. 3)', en: 'Pin (max 3)', zh: '置顶（最多3条）', ko: '고정 (최대 3개)' },
  'Sabitlemeyi kaldır': { az: 'Sabitləməni ləğv et', ru: 'Открепить', de: 'Lösen', en: 'Unpin', zh: '取消置顶', ko: '고정 해제' },
  'Mesaj ayrıntıları': { az: 'Mesaj təfərrüatları', ru: 'Сведения о сообщении', de: 'Nachrichtendetails', en: 'Message details', zh: '消息详情', ko: '메시지 상세 정보' },
  'Düzenle (15 dk içinde)': { az: 'Redaktə et (15 dəq ərzində)', ru: 'Изменить (в течение 15 мин)', de: 'Bearbeiten (innerhalb 15 Min.)', en: 'Edit (within 15 min)', zh: '编辑（15分钟内）', ko: '수정 (15분 이내)' },
  'Geri al': { az: 'Geri al', ru: 'Отменить отправку', de: 'Zurückrufen', en: 'Unsend', zh: '撤回', ko: '전송 취소' },
  'Bu mesaj geri alındı': { az: 'Bu mesaj geri alındı', ru: 'Сообщение отменено', de: 'Nachricht wurde zurückgerufen', en: 'This message was unsent', zh: '此消息已撤回', ko: '전송이 취소된 메시지입니다' },
  'Şu an aktif': { az: 'İndi aktivdir', ru: 'В сети', de: 'Jetzt aktiv', en: 'Active now', zh: '当前在线', ko: '현재 활동 중' },
  'Gönderildi': { az: 'Göndərildi', ru: 'Отправлено', de: 'Gesendet', en: 'Sent', zh: '已发送', ko: '전송됨' },
  'Teslim edildi': { az: 'Çatdırıldı', ru: 'Доставлено', de: 'Zugestellt', en: 'Delivered', zh: '已送达', ko: '전달됨' },
  'Görüldü': { az: 'Görüldü', ru: 'Просмотрено', de: 'Gesehen', en: 'Seen', zh: '已读', ko: '읽음' },
  'İletildi': { az: 'Yönləndirildi', ru: 'Переслано', de: 'Weitergeleitet', en: 'Forwarded', zh: '已转发', ko: '전달됨' },
  'Mesaj kopyalandı.': { az: 'Mesaj kopyalandı.', ru: 'Сообщение скопировано.', de: 'Nachricht kopiert.', en: 'Message copied.', zh: '消息已复制。', ko: '메시지가 복사되었습니다.' },
  'Sohbet ara...': { az: 'Söhbət axtar...', ru: 'Поиск чатов...', de: 'Chats durchsuchen...', en: 'Search chats...', zh: '搜索聊天...', ko: '채팅 검색...' },

  // Giriş / Kayıt
  'Giriş Yap': { az: 'Daxil ol', ru: 'Войти', de: 'Anmelden', en: 'Log In', zh: '登录', ko: '로그인' },
  'Kayıt Ol': { az: 'Qeydiyyatdan keç', ru: 'Регистрация', de: 'Registrieren', en: 'Sign Up', zh: '注册', ko: '가입하기' },
  'Şifremi Unuttum': { az: 'Şifrəmi unutdum', ru: 'Забыли пароль?', de: 'Passwort vergessen?', en: 'Forgot Password', zh: '忘记密码', ko: '비밀번호 찾기' },
  'Devam Et': { az: 'Davam et', ru: 'Продолжить', de: 'Weiter', en: 'Continue', zh: '继续', ko: '계속' },
};

// Küçük harfli hızlı erişim haritası
const LOWER_DICT = new Map<string, LangRow>();
for (const [k, v] of Object.entries(DICT)) {
  LOWER_DICT.set(k.toLocaleLowerCase('tr-TR'), v);
}

/**
 * Dinamik sayısal/zaman ifadelerini anında 7 dile çevirir (ör. "5 beğeni", "3 dk önce", "2/70 hikâye seçildi").
 */
function translateDynamicPatterns(raw: string, lang: Exclude<AppLanguageCode, 'tr'>): string | null {
  const s = raw.trim();

  // "az önce"
  if (s === 'az önce') {
    return {
      az: 'indicə',
      ru: 'только что',
      de: 'gerade eben',
      en: 'just now',
      zh: '刚刚',
      ko: '방금 전',
    }[lang];
  }

  // "X dk önce"
  let m = s.match(/^(\d+)\s*dk önce$/i);
  if (m) {
    const n = m[1];
    return {
      az: `${n} dəq əvvəl`,
      ru: `${n} мин назад`,
      de: `vor ${n} Min.`,
      en: `${n}m ago`,
      zh: `${n}分钟前`,
      ko: `${n}분 전`,
    }[lang];
  }

  // "X sa önce"
  m = s.match(/^(\d+)\s*sa önce$/i);
  if (m) {
    const n = m[1];
    return {
      az: `${n} saat əvvəl`,
      ru: `${n} ч назад`,
      de: `vor ${n} Std.`,
      en: `${n}h ago`,
      zh: `${n}小时前`,
      ko: `${n}시간 전`,
    }[lang];
  }

  // "X gün önce"
  m = s.match(/^(\d+)\s*gün önce$/i);
  if (m) {
    const n = m[1];
    return {
      az: `${n} gün əvvəl`,
      ru: `${n} дн. назад`,
      de: `vor ${n} T.`,
      en: `${n}d ago`,
      zh: `${n}天前`,
      ko: `${n}일 전`,
    }[lang];
  }

  // "X beğeni"
  m = s.match(/^([\d.,]+)\s*beğeni$/i);
  if (m) {
    const n = m[1];
    return {
      az: `${n} bəyənmə`,
      ru: `${n} отм. «Нравится»`,
      de: `${n} „Gefällt mir“`,
      en: `${n} likes`,
      zh: `${n} 次赞`,
      ko: `좋아요 ${n}개`,
    }[lang];
  }

  // "X yorum"
  m = s.match(/^([\d.,]+)\s*yorum$/i);
  if (m) {
    const n = m[1];
    return {
      az: `${n} şərh`,
      ru: `${n} коммент.`,
      de: `${n} Kommentare`,
      en: `${n} comments`,
      zh: `${n} 条评论`,
      ko: `댓글 ${n}개`,
    }[lang];
  }

  // "X/70 hikâye seçildi"
  m = s.match(/^(\d+\/\d+)\s*hikâye seçildi$/i);
  if (m) {
    const n = m[1];
    return {
      az: `${n} hekayə seçildi`,
      ru: `Выбрано историй: ${n}`,
      de: `${n} Storys gewählt`,
      en: `${n} stories selected`,
      zh: `已选 ${n} 条快拍`,
      ko: `스토리 ${n} 선택됨`,
    }[lang];
  }

  // "X yeni mesaj"
  m = s.match(/^(\d+)\s*yeni mesaj$/i);
  if (m) {
    const n = m[1];
    return {
      az: `${n} yeni mesaj`,
      ru: `${n} новых сообщ.`,
      de: `${n} neue Nachrichten`,
      en: `${n} new messages`,
      zh: `${n} 条新消息`,
      ko: `새 메시지 ${n}개`,
    }[lang];
  }

  // "İlgili gönderiler ve Reks (N)"
  m = s.match(/^İlgili gönderiler ve Reks\s*\((\d+)\)$/i);
  if (m) {
    const n = m[1];
    return {
      az: `Əlaqəli paylaşımlar və Reks (${n})`,
      ru: `Публикации и Reks (${n})`,
      de: `Beiträge und Reks (${n})`,
      en: `Related posts & Reks (${n})`,
      zh: `相关帖子与 Reks (${n})`,
      ko: `관련 게시물 및 Reks (${n})`,
    }[lang];
  }

  return null;
}

/**
 * Türkçe bir arayüz metnini hedef uygulama diline anında çevirir.
 * Sözlükte yoksa null döndürür (gerekirse dinamik arka plan çevirisine devredilebilir).
 */
export function lookupUiTranslation(text: string, lang: AppLanguageCode): string | null {
  if (lang === 'tr') return text;
  const trimmed = text.trim();
  if (!trimmed) return text;

  const exact = DICT[trimmed]?.[lang];
  if (exact) return text.replace(trimmed, exact);

  const lower = LOWER_DICT.get(trimmed.toLocaleLowerCase('tr-TR'))?.[lang];
  if (lower) return text.replace(trimmed, lower);

  const dynamic = translateDynamicPatterns(trimmed, lang);
  if (dynamic) return text.replace(trimmed, dynamic);

  return null;
}
