insert into subjects (slug, name_ua, icon, color) values
('ukrainian', 'Українська мова', '📝', '#3B82F6'),
('math', 'Математика', '📐', '#8B5CF6'),
('history', 'Історія України', '📜', '#F59E0B'),
('english', 'Англійська мова', '🌍', '#10B981'),
('biology', 'Біологія', '🌱', '#22C55E'),
('physics', 'Фізика', '⚛️', '#6366F1'),
('chemistry', 'Хімія', '🧪', '#EC4899'),
('geography', 'Географія', '🗺️', '#14B8A6')
on conflict (slug) do update set name_ua = excluded.name_ua, icon = excluded.icon, color = excluded.color;

insert into badge_definitions (slug, name_ua, description_ua, emoji, trigger_type, trigger_value, is_rare, xp_reward) values
('first_test', 'НМТ не страшно', 'Пройшов перший тест', '💀', 'tests_count', '{"count": 1}', false, 25),
('night_owl', 'Сова', 'Пройшов тест між 00:00 та 04:00', '🌙', 'session_time', '{"from": 0, "to": 4}', false, 30),
('coffee_gone', 'Кава закінчилась', '5 сесій за один день', '☕', 'sessions_per_day', '{"count": 5}', false, 50),
('zombie', 'Зомбі', '7 днів підряд', '🧟', 'streak', '{"days": 7}', false, 100),
('parents_dont_know', 'Батьки не знають', '3 сесії після 23:00 за тиждень', '📵', 'late_night', '{"sessions": 3, "hour": 23, "within_days": 7}', false, 40),
('google_not_needed', 'Гугл не потрібен', '10 правильних відповідей поспіль', '🎯', 'streak_answers', '{"count": 10}', false, 75),
('olympian', 'Олімпірць', 'Перемога у щоденному виклику', '🏅', 'daily_challenge_win', '{}', false, 60),
('excellent', 'Відмінник', '95%+ на повному тесті', '🤓', 'score', '{"percent": 95, "min_questions": 20}', false, 80),
('no_chance', 'Без шансів', 'Обігнав когось з XP на 200+ вище', '😤', 'leaderboard', '{}', true, 100),
('best_school', 'Краща школа', 'Твоя школа №1 в регіоні', '🏫', 'school_rank', '{"rank": 1}', true, 150),
('ghost', 'Примара', 'Тест рівно о 03:00', '👻', 'session_time', '{"exact_hour": 3}', true, 50),
('top_100', 'Перший крок', 'Потрапив у топ 100 глобально', '🚀', 'global_rank', '{"rank": 100}', false, 100),
('speed_demon', 'Блискавка', '90%+ менш ніж за половину часу', '⚡', 'speed_and_score', '{"score_percent": 90, "time_ratio": 0.5}', true, 120),
('grinder', 'Стаханівець', '50 тестів загалом', '⛏️', 'tests_count', '{"count": 50}', false, 200),
('legend', 'Легенда Арени', 'Досяг рангу 200 з Усього', '👑', 'rank', '{"rank": "👑 200 з Усього"}', true, 500)
on conflict (slug) do update set
  name_ua = excluded.name_ua,
  description_ua = excluded.description_ua,
  emoji = excluded.emoji,
  trigger_type = excluded.trigger_type,
  trigger_value = excluded.trigger_value,
  is_rare = excluded.is_rare,
  xp_reward = excluded.xp_reward;

insert into badge_definitions (slug, name_ua, description_ua, emoji, trigger_type, trigger_value, is_rare, xp_reward, coin_price, donor_coin_price, is_shop_item) values
('f2p', 'F2P Легенда', 'Зібрав монетні прикраси без переваги за донат', '🆓', 'shop_collection', '{"coin_only_cosmetics": true}', true, 0, 0, 1000000, true),
('collector', 'Колекціонер', 'Має 10 предметів у інвентарі', '🎒', 'inventory_count', '{"count": 10}', false, 100, null, null, false),
('duelist', 'Дуелянт', 'Виграв першу дуель', '⚔️', 'duel_wins', '{"count": 1}', false, 80, null, null, false),
('monthly_spark', 'Іскра місяця', 'Досяг першої місячної віхи', '✨', 'season_milestone', '{"tier": 1}', false, 50, null, null, false)
on conflict (slug) do update set
  name_ua = excluded.name_ua,
  description_ua = excluded.description_ua,
  emoji = excluded.emoji,
  trigger_type = excluded.trigger_type,
  trigger_value = excluded.trigger_value,
  is_rare = excluded.is_rare,
  xp_reward = excluded.xp_reward,
  coin_price = excluded.coin_price,
  donor_coin_price = excluded.donor_coin_price,
  is_shop_item = excluded.is_shop_item;

insert into quests (slug, title_ua, description_ua, emoji, quest_type, requirement_type, requirement_value, xp_reward) values
('daily_3_tests', 'Трійка за день', 'Пройди 3 тести сьогодні', '📚', 'daily', 'tests_count', '{"count": 3}', 75),
('daily_80_score', 'Стабільний результат', 'Отримай 80%+ у будь-якому тесті', '✅', 'daily', 'score_threshold', '{"percent": 80}', 60),
('weekly_10_tests', 'Тижневий марафон', 'Пройди 10 тестів за тиждень', '🏃', 'weekly', 'tests_count', '{"count": 10}', 250),
('weekly_math_focus', 'Математичний ривок', 'Пройди 5 тестів з математики', '📐', 'weekly', 'subject_tests', '{"subject": "math", "count": 5}', 220)
on conflict (slug) do update set
  title_ua = excluded.title_ua,
  description_ua = excluded.description_ua,
  emoji = excluded.emoji,
  quest_type = excluded.quest_type,
  requirement_type = excluded.requirement_type,
  requirement_value = excluded.requirement_value,
  xp_reward = excluded.xp_reward,
  is_active = true;

insert into daily_challenges (date, subject_id, title_ua, description_ua, min_score_percent, xp_reward, bonus_xp_for_first)
select current_date, id, 'Сьогоднішній ривок', 'Набери 70%+ у тесті з математики та забери бонус XP.', 70, 100, 50
from subjects where slug = 'math'
on conflict (date) do nothing;

-- Cosmetic shop starter catalog (Ukrainian-themed). Coins ("гривеньки") buy cosmetics only.
-- money_price_uah is set on a couple of premium items for the LiqPay direct-purchase path.
insert into cosmetics (slug, name_ua, description_ua, type, rarity, coin_price, money_price_uah, is_premium, css_value) values
('frame_vyshyvanka', 'Вишиванка', 'Орнаментована рамка у стилі вишиванки', 'avatar_frame', 'rare', 300, null, false, 'linear-gradient(135deg,#d62828,#fff,#d62828)'),
('frame_kalyna', 'Калина', 'Червоно-зелена рамка з мотивом калини', 'avatar_frame', 'common', 150, null, false, 'linear-gradient(135deg,#c1121f,#588157)'),
('frame_gold_200', 'Золото 200', 'Преміум золота рамка для майбутніх 200-бальників', 'avatar_frame', 'legendary', 2500, 99.00, true, 'linear-gradient(135deg,#f6c453,#b8860b)'),
('color_sun', 'Сонях', 'Соняшниково-жовтий колір ніку', 'name_color', 'common', 100, null, false, '#f4b400'),
('color_azure', 'Небо', 'Блакитний колір ніку', 'name_color', 'common', 100, null, false, '#0ea5e9'),
('color_legendary', 'Легендарний', 'Градірнтний колір для топ-гравців', 'name_color', 'epic', 800, 49.00, true, '#9333ea'),
('flair_owl', 'Сова-відмінниця', 'Значок нічного зубрили', 'flair', 'common', 120, null, false, '🦉'),
('flair_trident', 'Тризуб', 'Патріотичний значок профілю', 'flair', 'rare', 400, null, false, '🔱'),
('hud_dark_forest', 'Темний ліс', 'Темна тема для HUD у розширенні', 'hud_theme', 'rare', 350, null, false, '#0e1512'),
('hud_sunrise', 'Світанок', 'Тепла світла тема для HUD', 'hud_theme', 'common', 200, null, false, '#fff7ed')
on conflict (slug) do update set
  name_ua = excluded.name_ua,
  description_ua = excluded.description_ua,
  type = excluded.type,
  rarity = excluded.rarity,
  coin_price = excluded.coin_price,
  money_price_uah = excluded.money_price_uah,
  is_premium = excluded.is_premium,
  css_value = excluded.css_value,
  is_active = true;

-- Backpacks (рюкзаки): fixed, transparent coin bundles bought with real money (LiqPay).
-- NOT random loot boxes - contents are stated up front. Bigger packs give better value.
insert into coin_packs (slug, name_ua, description_ua, coin_amount, price_uah) values
('backpack_small', 'Малий рюкзак', '500 гривеньок для старту', 500, 49.00),
('backpack_medium', 'Середній рюкзак', '1200 гривеньок - вигідніше', 1200, 99.00),
('backpack_large', 'Великий рюкзак', '3000 гривеньок для колекціонерів', 3000, 199.00),
('backpack_school', 'Шкільний рюкзак', '7000 гривеньок - найкраща ціна', 7000, 399.00)
on conflict (slug) do update set
  name_ua = excluded.name_ua,
  description_ua = excluded.description_ua,
  coin_amount = excluded.coin_amount,
  price_uah = excluded.price_uah,
  is_active = true;

-- Seasons: current NMT cycle + monthly event are created/rolled by roll_seasons().
select public.roll_seasons();

-- Free monthly milestones. They are display-only progress markers, not a paid pass.
insert into season_tiers (season_id, tier, xp_required, reward_coins, reward_cosmetic_id, track)
select s.id, t.tier, t.xp_required, t.reward_coins,
       (select id from cosmetics where slug = t.cosmetic_slug),
       t.track
from seasons s
cross join (values
  (1, 200,  0, null, 'free'),
  (2, 600,  0, null, 'free'),
  (3, 1200, 0, null, 'free'),
  (4, 2000, 0, null, 'free')
) as t(tier, xp_required, reward_coins, cosmetic_slug, track)
where s.slug = 'monthly-current'
on conflict (season_id, tier, track) do update set
  xp_required = excluded.xp_required,
  reward_coins = excluded.reward_coins,
  reward_cosmetic_id = excluded.reward_cosmetic_id;

delete from season_tiers where track = 'premium';
update seasons set is_active = false where slug = 'bp-current';
