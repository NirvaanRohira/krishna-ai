// Every name in our library (data/scripture), and well-known ones that aren't in it yet. A sentence with one
// of these is about the books, so it waits to be checked. __tests__/lib/check/claims.test.ts fails when
// a name in the library is missing here.

const NAMES = `
  Abhimanyu Adhiratha Aditi Adityas Aghasura Agnidhra Airavata Aitareya Ajamila Akrura Ambarisha Ananta Angiras
  Aniruddha Archi Arjun Arjuna Aryaman Ashvatthama Ashvins Ashwatthama Ayodhya Babhruvahana Bajrangbali Bakasura
  Balaram Balarama Balram Barbarik Bhadra Bhagavad Bhagavatam Bhagiratha Bhanu Bharadwaja Bharata Bhaumasura Bhima
  Bhishma Bhishmaka Bhrigu Brahma Brahman Brihannala Brihaspati Brihatsaman Chaitanya Charitamrita Chitraketu Chitrangada
  Chitraratha Dadhichi Daityas Daksha Dasharatha Devahuti Devaki Dhanvantari Dhrishtadyumna Dhritarashtra Dhruva
  Draupadi Drona Dronacharya Drupada Duhshasana Durvasa Duryodhana Dushasana Dushyanta Dvivida Dwarka Ekadashi Ekalavya
  Eklavya Gajendra Gandhara Gandhari Gandhi Gandiva Ganesha Ganga Garga Garuda Gayatri Ghatotkacha Gokul Govardhan
  Hamsa Hanuman Harishchandra Hastinapura Hidimba Hidimbi Hiranyakashipu Hiranyaksha Ikshvaku Indra Indraprastha
  Indras Iravan Ishavasya Ishvara Jambavan Jambavati Jambudvipa Janaka Janakas Janamejaya Janmashtami Jarasandha
  Jayadratha Kaikeyi Kalindi Kaliya Kalki Kamsa Kandarpa Kansa Kapila Kardama Katha Kaurava Kauravas Keshi
  Khandava Khatu Khatvanga Kichaka Kripa Krishna Kritavarma Kubera Kubja Kunti Kurukshetra Kurus Kusha Lakshmana
  Lakshmi Lanka Lomaharshana Madri Magadha Mahabharata Maitreya Mandukya Manus Margashirsha Markandeya Maruts Mathura
  Mitravinda Mohini Muchukunda Mundaka Nabhi Nachiketa Nagnajiti Naimisha Nakula Nanda Narada Naraka Narakasura
  Narayana Nishada Nriga Panchajanya Pandava Pandavas Pandu Parashurama Parikshit Parva Parvati Patanjali Pingala
  Pippalada Prachetas Prachinabarhi Pradyumna Prahlada Prashna Prithu Priyavrata Purana Puranas Puranjana Pururava
  Putana Radha Rakshasa Rakshasas Ramayana Rantideva Ravan Ravana Rishabha Rohini Rudra Rudras Rukmi Rukmini Sagara Sahadeva Samba
  Samhita Sandipani Sanjaya Satrajit Satyabhama Satyaki Satyavati Saubhari Shakti Shakuni Shakuntala Shalva Shalya
  Shambhala Shamika Shantanu Shaunaka Shikhandi Shishupala Shiva Shringi Shuka Shyam Skanda Subhadra Sudama Sudyumna
  Sukanya Syamantaka Taittiriya Takshaka Trinavarta Trishanku Trivakra Ucchaihshravas Uddhav Uddhava Ulupi Upanishad
  Upanishads Urvashi Ushanas Uttara Vaishampayana Vaivarta Vajashravasa Valmiki Vamana Varuna Vasudeva Vasuki Vasus
  Vedanta Vedas Vichitravirya Vidura Vijaya Vikarna Virabhadra Virata Vishnu Vishnuyashas Vivasvan Vrindavan Vrishaketu
  Duhshala Ambika Ambalika Varanavata Khandavaprastha Devavrata Parashara Kripacharya Kripi Sairandhri Yuyutsu
  Mahaprasthana Svargarohana Sudarshana Jagannath Holika Chaturdashi Balabhadra Santarana Jyotisar Yajur Atharva
  Chandogya Uddalaka Shvetaketu Brihadaranyaka Sutras
  Vrishnis Vritra Vyasa Vyoma Yadava Yadavas Yakshas Yamuna Yashoda Yayati Yogamaya Yudhishthira
`.trim().split(/\s+/)

// These are also ordinary words in Hinglish ("bana", "jara", "karna"), so they count only with a capital.
const SHORT = `
  Karna Agni Amba Anga Bali Bana Diti Gaya Gita Isha Jara Jaya Kali Kena Kuru Manu Meru Naga Nara Nimi Puru Ram Rama Sama
  Sati Sita Suta Uma Usha Vayu Vena Yama Yuga
`.trim().split(/\s+/)

// People drop the last a: Arjun, Bhishm.
const LIBRARY = new RegExp(`\\b(?:${NAMES.map((n) => (n.length > 5 && n.endsWith('a') ? `${n}?` : n)).join('|')})\\b`, 'i')
const LIBRARY_SHORT = new RegExp(`\\b(?:${SHORT.join('|')})\\b`)

export const libraryName = (text: string): boolean => LIBRARY.test(text) || LIBRARY_SHORT.test(text)
