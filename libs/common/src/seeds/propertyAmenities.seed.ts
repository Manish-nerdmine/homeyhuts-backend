import { connect, connection } from 'mongoose';
import {
  PropertyAmenitiesAndTypeSchema,
  PropertyAmenitiesSchema,
  PropertyAmenitiesTypeSchema,
} from '../models';

const amenitiesTypeDataToSeed = [
  {
    name: 'General',
    code: 'general',
    show: ['property_create'],
  },
  {
    name: 'Scenic View',
    code: 'scenicView',
    show: ['property_update'],
  },
  {
    name: 'BathRoom',
    code: 'bathroom',
    show: ['property_update'],
  },
  {
    name: 'Bedroom and laundry',
    code: 'bedroomAndLaundry',
    show: ['property_update'],
  },
  {
    name: 'Entertainment',
    code: 'entertainment',
    show: ['property_update'],
  },
  {
    name: 'Family',
    code: 'family',
    show: ['property_update'],
  },
  {
    name: 'Heating & cooling',
    code: 'heatingCooling',
    show: ['property_update'],
  },
  {
    name: 'safety',
    code: 'safety',
    show: ['search', 'property_update'],
  },
  {
    name: 'Internet and office',
    code: 'internetAndOffice',
    show: ['property_update'],
  },
  {
    name: 'Kitchen and Dining',
    code: 'kitchenAndDining',
    show: ['property_update'],
  },
  {
    name: 'Location features',
    code: 'locationFeatures',
    show: ['property_update'],
  },
  {
    name: 'Outdoor',
    code: 'outdoor',
    show: ['property_update'],
  },
  {
    name: 'Parking & facilities',
    code: 'parkingFacilities',
    show: ['property_update'],
  },
  {
    name: 'Services',
    code: 'services',
    show: ['property_update'],
  },
  {
    name: 'Features',
    code: 'features',
    show: ['search'],
  },
  {
    name: 'Essentials',
    code: 'essentials',
    show: ['search'],
  },
];

const amenitiesDataToSeed = [
  {
    name: 'Wifi',
    code: 'wifi',
    description: 'wifi your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009301.svg',
    typeCode: 'general',
  },
  {
    name: 'TV',
    code: 'tv',
    description: 'TV your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009305.svg',
    typeCode: 'general',
  },
  {
    name: 'Kitchen',
    code: 'kitchen',
    description: 'Kitchen your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009302.svg',
    typeCode: 'general',
  },
  {
    name: 'Washer',
    code: 'washer',
    description: 'Washer your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009303.svg',
    typeCode: 'general',
  },
  {
    name: 'Hair Dryer',
    code: 'hairDryer',
    description: 'Hair Dryer your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009304.svg',
    typeCode: 'general',
  },
  {
    name: 'Air Conditioning',
    code: 'airConditioning',
    description: 'Air Conditioning your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009306.svg',
    typeCode: 'general',
  },
  {
    name: 'Free Parking On Premises',
    code: 'freeParking',
    description: 'Free Parking On Premises your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009307.svg',
    typeCode: 'general',
  },
  {
    name: 'Swimming Pool',
    code: 'swimmingPool',
    description: 'Swimming Pool your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009308.svg',
    typeCode: 'general',
  },
  {
    name: 'Hot Tub',
    code: 'hotTub',
    description: 'Hot Tub your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/hotTub.svg',
    typeCode: 'general',
  },
  {
    name: 'Fire Extinguisher',
    code: 'fireExtinguisher',
    description: 'Fire Extinguisher your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009310.svg',
    typeCode: 'general',
  },
  {
    name: 'Gym',
    code: 'gym',
    description: 'Gym your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009311.svg',
    typeCode: 'general',
  },
  {
    name: 'Beach Access',
    code: 'beachAccess',
    description: 'Beach Access your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009312.svg',
    typeCode: 'general',
  },
  {
    name: 'Smoke Alarm',
    code: 'smokeAlarm',
    description: 'Smoke Alarm your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009313.svg',
    typeCode: 'general',
  },
  {
    name: 'First Aid Kit',
    code: 'firstAidKit',
    description: 'First Aid Kit your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009314.svg',
    typeCode: 'general',
  },
  {
    name: 'Sound System',
    code: 'soundSystem',
    description: 'Sound System your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009315.svg',
    typeCode: 'general',
  },
  {
    name: 'Garden View',
    code: 'gardenView',
    description: 'Garden View to your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame.svg',
    typeCode: 'scenicView',
  },
  {
    name: 'Ocean View',
    code: 'oceanView',
    description: 'Ocean View to your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame%20(1).svg',
    typeCode: 'scenicView',
  },
  {
    name: 'Lake Front',
    code: 'lakeFront',
    description: 'Lake Front to your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Group.svg',
    typeCode: 'scenicView',
  },
  {
    name: 'Mountain View',
    code: 'mountainView',
    description: 'Mountain View to your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Group%20(1).svg',
    typeCode: 'scenicView',
  },
  {
    name: 'River Front',
    code: 'riverFront',
    description: 'River Front to your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame%20(2).svg',
    typeCode: 'scenicView',
  },
  {
    name: 'Bath',
    code: 'bath',
    description: 'Bath to your bathroom',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame%20(3).svg',
    typeCode: 'bathroom',
  },
  {
    name: 'Hair Dryer',
    code: 'hairDryer',
    description: 'Hair Dryer your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009304.svg',
    typeCode: 'bathroom',
  },
  {
    name: 'Shampoo',
    code: 'shampoo',
    description: 'Shampoo to your bathroom',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame%20(4).svg',
    typeCode: 'bathroom',
  },
  {
    name: 'Cleaning products',
    code: 'cleaningProducts',
    description: 'Cleaning products to your bathroom',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame%20(5).svg',
    typeCode: 'bathroom',
  },
  {
    name: 'Conditioner',
    code: 'conditioner',
    description: 'Conditioner to your bathroom',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame%20(6).svg',
    typeCode: 'bathroom',
  },
  {
    name: 'Body soap',
    code: 'bodySoap',
    description: 'Body soap to your bathroom',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame%20(7).svg',
    typeCode: 'bathroom',
  },
  {
    name: 'Bidet',
    code: 'bidet',
    description: 'Bidet to your bathroom',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame%20(8).svg',
    typeCode: 'bathroom',
  },
  {
    name: 'Hot Water',
    code: 'hotWater',
    description: 'Hot Water to your bathroom',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame%20(9).svg',
    typeCode: 'bathroom',
  },
  {
    name: 'Shower gel',
    code: 'showerGel',
    description: 'Shower gel to your bathroom',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Group%20(2).svg',
    typeCode: 'bathroom',
  },
  {
    name: 'Hot Tub',
    code: 'hotTub',
    description: 'Hot Tub your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/hotTub.svg',
    typeCode: 'bathroom',
  },
  {
    name: 'Shared tennis court',
    code: 'sharedTennisCourt',
    description: 'Shared tennis court to your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame%20(10).svg',
    typeCode: 'entertainment',
  },
  {
    name: 'Cinema',
    code: 'cinema',
    description: 'Cinema to your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame%20(11).svg',
    typeCode: 'entertainment',
  },
  {
    name: 'TV',
    code: 'tv',
    description: 'TV your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009305.svg',
    typeCode: 'entertainment',
  },
  {
    name: 'Sound System',
    code: 'soundSystem',
    description: 'Sound System your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009315.svg',
    typeCode: 'entertainment',
  },
  {
    name: 'Exercise Equipment',
    code: 'exerciseEquipment',
    description: 'Exercise Equipment to your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame%20(13).svg',
    typeCode: 'entertainment',
  },
  {
    name: 'Indoor Mini Bar',
    code: 'indoorMiniBar',
    description: 'Indoor Mini Bar to your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame%20(14).svg',
    typeCode: 'entertainment',
  },
  {
    name: 'Game Room',
    code: 'gameRoom',
    description: 'Game Room to your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame%20(15).svg',
    typeCode: 'entertainment',
  },
  {
    name: "Children's books and toys",
    code: 'childrenBooksToys',
    description: "Children's books and toys to your hotel",
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Family/Frame-3.svg',
    typeCode: 'family',
  },
  {
    name: 'Baby bath',
    code: 'babyBath',
    description: 'Baby bath to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Family/Frame-4.svg',
    typeCode: 'family',
  },
  {
    name: "Children's tableware",
    code: 'childrenTableware',
    description: "Children's tableware to your hotel",
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Family/Frame-2.svg',
    typeCode: 'family',
  },
  {
    name: 'Air Conditioning',
    code: 'airConditioning',
    description: 'Air Conditioning your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009306.svg',
    typeCode: 'heatingCooling',
  },
  {
    name: 'Ceiling fan',
    code: 'ceilingFan',
    description: 'Ceiling fan to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Heating%20&%20cooling/Frame.svg',
    typeCode: 'heatingCooling',
  },
  {
    name: 'Smoke Alarm',
    code: 'smokeAlarm',
    description: 'Smoke Alarm your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009313.svg',
    typeCode: 'safety',
  },
  {
    name: 'Security camera',
    code: 'securityCamera',
    description: 'Security camera to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Home%20saftey/Frame.svg',
    typeCode: 'safety',
  },
  {
    name: 'First Aid Kit',
    code: 'firstAidKit',
    description: 'First Aid Kit your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009314.svg',
    typeCode: 'safety',
  },
  {
    name: 'Wifi',
    code: 'wifi',
    description: 'wifi your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009301.svg',
    typeCode: 'internetAndOffice',
  },
  {
    name: 'Dedicated workspace',
    code: 'dedicatedWorkspace',
    description: 'Dedicated workspace to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Internet%20&%20office/Frame-1.svg',
    typeCode: 'internetAndOffice',
  },
  {
    name: 'Kitchen',
    code: 'kitchen',
    description: 'Kitchen your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009302.svg',
    typeCode: 'kitchenAndDining',
  },
  {
    name: 'Refrigerator',
    code: 'refrigerator',
    description: 'Refrigerator to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Kitchen%20&%20dining/Frame-8.svg',
    typeCode: 'kitchenAndDining',
  },
  {
    name: 'Microwave',
    code: 'microwave',
    description: 'Microwave to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Kitchen%20&%20dining/Frame.svg',
    typeCode: 'kitchenAndDining',
  },
  {
    name: 'Dishes and silverware',
    code: 'dishesAndSilverware',
    description: 'Dishes and silverware to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Kitchen%20&%20dining/Frame-1.svg',
    typeCode: 'kitchenAndDining',
  },
  {
    name: 'Stove',
    code: 'stove',
    description: 'Stove to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Kitchen%20&%20dining/Frame-2.svg',
    typeCode: 'kitchenAndDining',
  },
  {
    name: 'Kettle',
    code: 'kettle',
    description: 'Kettle to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Kitchen%20&%20dining/Frame-3.svg',
    typeCode: 'kitchenAndDining',
  },
  {
    name: 'Toaster',
    code: 'toaster',
    description: 'Toaster to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Kitchen%20&%20dining/Frame-12.svg',
    typeCode: 'kitchenAndDining',
  },
  {
    name: 'Wine glasses',
    code: 'wineGlasses',
    description: 'Wine glasses to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Kitchen%20&%20dining/Frame-4.svg',
    typeCode: 'kitchenAndDining',
  },
  {
    name: 'Rice cooker',
    code: 'riceCooker',
    description: 'Rice cooker to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Kitchen%20&%20dining/Frame-13.svg',
    typeCode: 'kitchenAndDining',
  },
  {
    name: 'Blender',
    code: 'blender',
    description: 'Blender to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Kitchen%20&%20dining/Frame-5.svg',
    typeCode: 'kitchenAndDining',
  },
  {
    name: 'Wine cellar',
    code: 'wineCellar',
    description: 'Wine cellar to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Kitchen%20&%20dining/Frame-14.svg',
    typeCode: 'kitchenAndDining',
  },
  {
    name: 'Barbecue utensils',
    code: 'barbecueUtensils',
    description: 'Barbecue utensils to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Kitchen%20&%20dining/Frame-6.svg',
    typeCode: 'kitchenAndDining',
  },
  {
    name: 'Dining table',
    code: 'diningTable',
    description: 'Dining table to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Kitchen%20&%20dining/Frame-15.svg',
    typeCode: 'kitchenAndDining',
  },
  {
    name: 'Dishwasher',
    code: 'dishwasher',
    description: 'Dishwasher to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Kitchen%20&%20dining/Frame-16.svg',
    typeCode: 'kitchenAndDining',
  },
  {
    name: 'Beach Access',
    code: 'beachAccess',
    description: 'Beach Access your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009312.svg',
    typeCode: 'locationFeatures',
  },
  {
    name: 'Private entrance',
    code: 'privateEntrance',
    description: 'Private entrance to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Location%20features/Frame.svg',
    typeCode: 'locationFeatures',
  },
  {
    name: 'Swimming Pool',
    code: 'swimmingPool',
    description: 'Swimming Pool your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009308.svg',
    typeCode: 'locationFeatures',
  },
  {
    name: 'Gym',
    code: 'gym',
    description: 'Gym your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009311.svg',
    typeCode: 'locationFeatures',
  },
  {
    name: 'Patio or balcony',
    code: 'patioBalcony',
    description: 'Patio or balcony to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Outdoor/Frame.svg',
    typeCode: 'outdoor',
  },
  {
    name: 'Outdoor furniture',
    code: 'outdoorFurniture',
    description: 'Outdoor furniture to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Outdoor/Frame-4.svg',
    typeCode: 'outdoor',
  },
  {
    name: 'Outdoor dining area',
    code: 'outdoorDiningArea',
    description: 'Outdoor dining area to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Outdoor/Frame-1.svg',
    typeCode: 'outdoor',
  },
  {
    name: 'BBQ grill gas',
    code: 'bbqGrillGas',
    description: 'BBQ grill gas to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Outdoor/Frame-5.svg',
    typeCode: 'outdoor',
  },
  {
    name: 'Private back garden',
    code: 'privateBackGarden',
    description: 'Private back garden',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Outdoor/Frame-6.svg',
    typeCode: 'outdoor',
  },
  {
    name: 'Sun loungers',
    code: 'sunLoungers',
    description: 'Sun loungers to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Outdoor/Frame-3.svg',
    typeCode: 'outdoor',
  },
  {
    name: 'Generator',
    code: 'generator',
    description: 'Generator to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Parking%20&%20facilities/Frame.svg',
    typeCode: 'parkingFacilities',
  },
  {
    name: 'Free Parking On Premises',
    code: 'freeParking',
    description: 'Free Parking On Premises your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009307.svg',
    typeCode: 'parkingFacilities',
  },
  {
    name: 'Private pool',
    code: 'privatePool',
    description: 'Private pool',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Parking%20&%20facilities/Frame-3.svg',
    typeCode: 'parkingFacilities',
  },
  {
    name: 'Washer',
    code: 'washer',
    description: 'Washer your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009303.svg',
    typeCode: 'parkingFacilities',
  },
  {
    name: 'Fire Extinguisher',
    code: 'fireExtinguisher',
    description: 'Fire Extinguisher your hotel',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009310.svg',
    typeCode: 'parkingFacilities',
  },
  {
    name: 'Long-term stays allowed',
    code: 'longTermStaysAllowed',
    description: 'Long-term stays allowed to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Services/Frame.svg',
    typeCode: 'services',
  },
  {
    name: 'Breakfast',
    code: 'breakfast',
    description: 'Breakfast to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Services/Frame-3.svg',
    typeCode: 'services',
  },
  {
    name: 'Luggage drop-off allowed',
    code: 'luggageDropOff',
    description: 'Luggage drop-off allowed to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Services/Frame-1.svg',
    typeCode: 'services',
  },
  {
    name: 'Property manager',
    code: 'propertyManager',
    description: 'Property manager to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Services/Frame-4.svg',
    typeCode: 'services',
  },
  {
    name: 'Airport transfer - included with your stay',
    code: 'airportTransfer',
    description: 'Airport transfer - included with your stay to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Services/Frame-2.svg',
    typeCode: 'services',
  },
  {
    name: 'Housekeeping - included with your stay',
    code: 'housekeeping',
    description: 'Housekeeping - included with your stay to your hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/amenities_icons/amenities_icons/Services/Frame-5.svg',
    typeCode: 'services',
  },
];

async function seedPropertyData() {
  await connect('mongodb+srv://<user>:<password>@<host>/masters');

  const PropertyAmenitiesTypeModel = connection.model(
    'PropertyAmenitiesTypeDocument',
    PropertyAmenitiesTypeSchema,
  );

  const PropertyAmenitiesModel = connection.model(
    'PropertyAmenitiesDocument',
    PropertyAmenitiesSchema,
  );

  const PropertyAmenitiesAndTypeModel = connection.model(
    'PropertyAmenitiesAndTypeDocument',
    PropertyAmenitiesAndTypeSchema,
  );

  try {
    // Step 1: Seed amenitiesType
    const amenitiesTypeDocs = await Promise.all(
      amenitiesTypeDataToSeed.map(async (item) => {
        const { code } = item;
        return await PropertyAmenitiesTypeModel.findOneAndUpdate(
          { code },
          item,
          { new: true, upsert: true }, // Create new or update existing
        );
      }),
    );

    console.log('Amenities Types seeded successfully');

    // Map amenitiesType codes to their ObjectIds for later use
    const amenitiesTypeMap = amenitiesTypeDocs.reduce((map, doc) => {
      map[doc.code] = doc._id;
      return map;
    }, {});

    // Step 2: Seed amenities and amenitiesAndAmenitiesType based on typeCode
    await Promise.all(
      amenitiesDataToSeed.map(async (item) => {
        const { typeCode } = item;

        // Only process if typeCode is present and valid
        if (typeCode && amenitiesTypeMap[typeCode]) {
          const amenitiesTypeId = amenitiesTypeMap[typeCode];

          // Insert or update the amenity
          const amenityDoc = await PropertyAmenitiesModel.findOneAndUpdate(
            { code: item.code },
            item,
            { new: true, upsert: true }, // Create new or update existing
          );

          // Insert into amenitiesAndAmenitiesType table
          await PropertyAmenitiesAndTypeModel.findOneAndUpdate(
            {
              amenitiesId: amenityDoc._id,
              amenitiesTypeId: amenitiesTypeId,
            },
            {
              amenitiesId: amenityDoc._id,
              amenitiesTypeId: amenitiesTypeId,
              amenitiesShow: false, // Default or any specific logic
            },
            { new: true, upsert: true },
          );
        } else {
          console.warn(
            `Skipped amenity with code ${item.code} due to missing or invalid typeCode.`,
          );
        }
      }),
    );

    console.log('Amenities and AmenitiesAndType seeded successfully based on typeCode.');
  } catch (error) {
    console.error('Error seeding property data:', error);
  } finally {
    await connection.close(); // Properly disconnect after seeding
  }
}

seedPropertyData();

// const amenities = [
//   {
//     code: 'tv',
//     name: 'Tv',
//     typeCode: 'general',
//     _id: '2819739812',
//   },
//   {
//     code: 'wifi',
//     name: 'Wifi',
//     typeCode: 'general',
//     _id: '28197398ss12',
//   },
//   {
//     code: 'pool',
//     name: 'Pool',
//     typeCode: 'Extra',
//     _id: '2819739223812',
//   },
// ];

// // create all amenities Type
// {general : "askjdkajbksd" , Extra : "2138791"}

// // Create all aminitiesAndAmenitiesType
// {"askjdkajbksd" : ['2819739812', '28197398ss12'] ,
//   "2138791" : ['2819739223812']
// }
