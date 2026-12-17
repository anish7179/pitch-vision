import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/pitchvision_v2';
await mongoose.connect(uri);
const db = mongoose.connection.db;

// What matches exist in spatial_events?
const matchIds = await db.collection('spatial_events').distinct('match_id');
console.log('Distinct match IDs in spatial_events:', matchIds.length, matchIds.slice(0, 5));

// What teams?
const teamIds = await db.collection('spatial_events').distinct('team_id');
console.log('Teams in spatial_events:', teamIds.slice(0, 10));

// Check Endrick / Brahim Diaz
const endrick = await db.collection('spatial_events').countDocuments({ player_name: 'Endrick' });
const brahim  = await db.collection('spatial_events').countDocuments({ player_name: 'Brahim Diaz' });
console.log('Endrick events:', endrick, '  Brahim events:', brahim);

// Total
const total = await db.collection('spatial_events').countDocuments();
console.log('Total spatial events:', total);

// Sample a random event to see structure
const sample = await db.collection('spatial_events').findOne({});
console.log('Sample event player_name:', sample?.player_name, 'team_id:', sample?.team_id, 'match_id:', sample?.match_id);

process.exit(0);
