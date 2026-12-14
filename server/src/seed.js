import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { User } from './models/User.js';
import { Auction } from './models/Auction.js';
import { Team } from './models/Team.js';
import { Player } from './models/Player.js';
import { Bid } from './models/Bid.js';

const TEAM_DATA = [
  { name: 'Royal Strikers', shortName: 'RST', color: '#F5B301', passKey: 'TEAM-RST001' },
  { name: 'Deccan Knights', shortName: 'DCK', color: '#EF4444', passKey: 'TEAM-DCK002' },
  { name: 'Metro Titans', shortName: 'MTT', color: '#22C55E', passKey: 'TEAM-MTT003' },
  { name: 'Apex Warriors', shortName: 'APW', color: '#FFFFFF', passKey: 'TEAM-APW004' },
  { name: 'Crown Challengers', shortName: 'CRC', color: '#D97706', passKey: 'TEAM-CRC005' },
  { name: 'Vanguard XI', shortName: 'VGX', color: '#A8A8A8', passKey: 'TEAM-VGX006' },
];

const PLAYERS_DATA = [
  // Marquee (6)
  { name: 'Aarav Sharma', role: 'Batsman', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak', age: 25, category: 'Marquee', basePrice: 10000, isOverseas: false, tags: ['Captain', 'Opener'] },
  { name: 'Vikramjit Singh', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm fast-medium', age: 27, category: 'Marquee', basePrice: 10000, isOverseas: false, tags: ['Finisher'] },
  { name: 'Liam Vance', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', age: 28, category: 'Marquee', basePrice: 10000, isOverseas: true, tags: ['Express'] },
  { name: 'Rishabh Verma', role: 'Wicketkeeper', battingStyle: 'Left-hand bat', bowlingStyle: 'None', age: 24, category: 'Marquee', basePrice: 10000, isOverseas: false, tags: ['Powerhitter'] },
  { name: 'Karanveer Gill', role: 'Batsman', battingStyle: 'Right-hand bat', bowlingStyle: 'None', age: 23, category: 'Marquee', basePrice: 10000, isOverseas: false, tags: ['Anchor'] },
  { name: 'Marcus Thorne', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', age: 29, category: 'Marquee', basePrice: 10000, isOverseas: true, tags: ['Death Overs'] },

  // Set A (10)
  { name: 'Siddharth Nair', role: 'Batsman', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm offbreak', age: 22, category: 'Set A', basePrice: 5000, isOverseas: false, tags: ['Top Order'] },
  { name: 'Pranav Kulkarni', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm orthodox', age: 26, category: 'Set A', basePrice: 5000, isOverseas: false, tags: ['Spinner'] },
  { name: 'Devansh Patel', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm legbreak', age: 25, category: 'Set A', basePrice: 5000, isOverseas: false, tags: ['Middle Order'] },
  { name: 'Arjun Menon', role: 'Wicketkeeper', battingStyle: 'Right-hand bat', bowlingStyle: 'None', age: 26, category: 'Set A', basePrice: 5000, isOverseas: false, tags: ['Keeper'] },
  { name: 'Harshvardhan Rao', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', age: 24, category: 'Set A', basePrice: 5000, isOverseas: false, tags: ['Swing'] },
  { name: 'Nikhil Deshmukh', role: 'Batsman', battingStyle: 'Right-hand bat', bowlingStyle: 'None', age: 27, category: 'Set A', basePrice: 5000, isOverseas: false, tags: ['Finisher'] },
  { name: 'Tanmay Joshi', role: 'Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm fast', age: 23, category: 'Set A', basePrice: 5000, isOverseas: false, tags: ['Yorker'] },
  { name: 'Yashwant Reddy', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm offbreak', age: 28, category: 'Set A', basePrice: 5000, isOverseas: false, tags: ['Utility'] },
  { name: 'Kabir Malhotra', role: 'Batsman', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', age: 21, category: 'Set A', basePrice: 5000, isOverseas: false, tags: ['U-23'] },
  { name: 'Zaid Qureshi', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm legbreak', age: 25, category: 'Set A', basePrice: 5000, isOverseas: false, tags: ['Wrist Spin'] },

  // Set B (10)
  { name: 'Rohan Chatterjee', role: 'Batsman', battingStyle: 'Left-hand bat', bowlingStyle: 'None', age: 24, category: 'Set B', basePrice: 2000, isOverseas: false, tags: ['Opener'] },
  { name: 'Anirudh Iyer', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak', age: 29, category: 'Set B', basePrice: 2000, isOverseas: false, tags: ['Powerplay'] },
  { name: 'Varun Shetty', role: 'Wicketkeeper', battingStyle: 'Right-hand bat', bowlingStyle: 'None', age: 22, category: 'Set B', basePrice: 2000, isOverseas: false, tags: ['Backup WK'] },
  { name: 'Omkar Sawant', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', age: 23, category: 'Set B', basePrice: 2000, isOverseas: false, tags: ['Pace AR'] },
  { name: 'Tejas Bhosale', role: 'Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm orthodox', age: 27, category: 'Set B', basePrice: 2000, isOverseas: false, tags: ['Economy'] },
  { name: 'Mayank Tiwari', role: 'Batsman', battingStyle: 'Right-hand bat', bowlingStyle: 'None', age: 26, category: 'Set B', basePrice: 2000, isOverseas: false, tags: ['Middle Order'] },
  { name: 'Shubham Pandey', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm spin', age: 24, category: 'Set B', basePrice: 2000, isOverseas: false, tags: ['All-round'] },
  { name: 'Kunal Kapoor', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', age: 25, category: 'Set B', basePrice: 2000, isOverseas: false, tags: ['Hit Deck'] },
  { name: 'Aditya Sen', role: 'Wicketkeeper', battingStyle: 'Left-hand bat', bowlingStyle: 'None', age: 20, category: 'Set B', basePrice: 2000, isOverseas: false, tags: ['U-21'] },
  { name: 'Saurabh Mishra', role: 'Batsman', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak', age: 28, category: 'Set B', basePrice: 2000, isOverseas: false, tags: ['Experienced'] },

  // Local (8)
  { name: 'Chaitanya Gokhale', role: 'Batsman', battingStyle: 'Right-hand bat', bowlingStyle: 'None', age: 20, category: 'Local', basePrice: 1000, isOverseas: false, tags: ['College'] },
  { name: 'Farhan Khan', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', age: 21, category: 'Local', basePrice: 1000, isOverseas: false, tags: ['Local Pace'] },
  { name: 'Gaurav Saini', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', age: 22, category: 'Local', basePrice: 1000, isOverseas: false, tags: ['Local'] },
  { name: 'Ishaan Dubey', role: 'Wicketkeeper', battingStyle: 'Right-hand bat', bowlingStyle: 'None', age: 19, category: 'Local', basePrice: 1000, isOverseas: false, tags: ['Freshman'] },
  { name: 'Nitin Chauhan', role: 'Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm orthodox', age: 23, category: 'Local', basePrice: 1000, isOverseas: false, tags: ['Local Spin'] },
  { name: 'Pratik Pawar', role: 'Batsman', battingStyle: 'Left-hand bat', bowlingStyle: 'None', age: 21, category: 'Local', basePrice: 1000, isOverseas: false, tags: ['Striker'] },
  { name: 'Rajat Bose', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm legbreak', age: 22, category: 'Local', basePrice: 1000, isOverseas: false, tags: ['Local'] },
  { name: 'Uday Hegde', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', age: 24, category: 'Local', basePrice: 1000, isOverseas: false, tags: ['Death'] },

  // Guest (6)
  { name: 'Oliver Grant', role: 'Batsman', battingStyle: 'Left-hand bat', bowlingStyle: 'None', age: 27, category: 'Guest', basePrice: 5000, isOverseas: true, tags: ['Guest'] },
  { name: 'Dylan Brooks', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', age: 26, category: 'Guest', basePrice: 5000, isOverseas: true, tags: ['Guest'] },
  { name: 'Noah Sterling', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak', age: 28, category: 'Guest', basePrice: 5000, isOverseas: true, tags: ['Guest'] },
  { name: 'Ethan Cole', role: 'Wicketkeeper', battingStyle: 'Right-hand bat', bowlingStyle: 'None', age: 25, category: 'Guest', basePrice: 4000, isOverseas: true, tags: ['Guest'] },
  { name: 'Samir Al-Mansoor', role: 'Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm fast-medium', age: 24, category: 'Guest', basePrice: 4000, isOverseas: true, tags: ['Guest'] },
  { name: 'Lucas Bennett', role: 'Batsman', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', age: 26, category: 'Guest', basePrice: 4000, isOverseas: true, tags: ['Guest'] },
];

async function seed() {
  await connectDB();

  console.log('Clearing existing demo data for organizer@soldout.app...');
  let organizer = await User.findOne({ email: 'organizer@soldout.app' });
  if (organizer) {
    const oldAuctions = await Auction.find({ organizer: organizer._id });
    const oldIds = oldAuctions.map((a) => a._id);
    await Promise.all([
      Bid.deleteMany({ auction: { $in: oldIds } }),
      Player.deleteMany({ auction: { $in: oldIds } }),
      Team.deleteMany({ auction: { $in: oldIds } }),
      Auction.deleteMany({ _id: { $in: oldIds } }),
    ]);
  } else {
    const passwordHash = await bcrypt.hash('Password123!', 12);
    organizer = await User.create({
      name: 'Demo Organizer',
      email: 'organizer@soldout.app',
      passwordHash,
    });
  }

  const auctionDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const auction = await Auction.create({
    organizer: organizer._id,
    name: 'Soldout Premier League 2026',
    date: auctionDate,
    purse: 100000,
    minSquad: 11,
    maxSquad: 18,
    maxOverseas: 4,
    incrementRules: [
      { upTo: 10000, increment: 1000 },
      { upTo: 25000, increment: 2500 },
      { upTo: null, increment: 5000 },
    ],
    passKey: 'AUC-SPL26A',
    settings: {
      timerEnabled: false,
      timerSeconds: 30,
      showOtherTeamPurses: true,
      allowSelfRegistration: true,
      minBasePrice: 1000,
      isPublic: true,
    },
  });

  const teams = await Team.insertMany(
    TEAM_DATA.map((t) => ({
      ...t,
      auction: auction._id,
      purseRemaining: auction.purse,
    }))
  );

  const players = await Player.insertMany(
    PLAYERS_DATA.map((p) => ({
      ...p,
      auction: auction._id,
      status: 'available',
    }))
  );

  // Retain 2 marquee players for demonstration
  const retainTargets = [
    { player: players[0], team: teams[0], price: 15000 },
    { player: players[1], team: teams[1], price: 15000 },
  ];

  for (const { player, team, price } of retainTargets) {
    player.status = 'retained';
    player.soldTo = team._id;
    player.soldPrice = price;
    await player.save();

    team.purseRemaining -= price;
    team.players.push(player._id);
    await team.save();
  }

  console.log('Seed complete!');
  console.log('Organizer login: organizer@soldout.app / Password123!');
  console.log(`Auction: ${auction.name} (ID: ${auction._id}, Key: ${auction.passKey})`);
  console.log(`Created ${teams.length} teams and ${players.length} players (2 retained).`);

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
